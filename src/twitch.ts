// Twitch Client IDs are public identifiers and are intentionally embedded in this browser app.
export const TWITCH_CLIENT_ID = "1covv08i18buacauk3j8ydgiyzudwq";
export const TWITCH_BOT_LOGIN = "devxtst";

export interface TwitchIdentity {
  userId: string;
  login: string;
}

export interface TwitchAuthSession extends TwitchIdentity {
  accessToken: string;
  expiresIn: number;
}

export interface TwitchChatMessage {
  userId: string;
  username: string;
  isSub: boolean;
  text: string;
}

export interface TwitchChannel {
  id: string;
  login: string;
  displayName: string;
}

const STATE_KEY = "piw-sorteios:twitch-oauth-state";
const VERIFIER_KEY = "piw-sorteios:twitch-oauth-verifier";
const REDIRECT_KEY = "piw-sorteios:twitch-oauth-redirect";

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((value) => { binary += String.fromCharCode(value); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomUrlSafe(length = 32): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

async function responseError(response: Response): Promise<string> {
  try {
    const data = await response.json() as { message?: string; error?: string; error_description?: string };
    return data.message ?? data.error_description ?? data.error ?? ("Twitch respondeu HTTP " + response.status + ".");
  } catch {
    return "Twitch respondeu HTTP " + response.status + ".";
  }
}

export function extractTwitchChannel(chatUrl: string): string | null {
  const trimmed = chatUrl.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed.includes("://") ? trimmed : "https://" + trimmed);
    if (!/(^|\.)twitch\.tv$/i.test(url.hostname)) return null;

    const parts = url.pathname.split("/").filter(Boolean);
    const popoutIndex = parts.findIndex((part) => part.toLowerCase() === "popout");
    const channel = (popoutIndex >= 0 ? parts[popoutIndex + 1] : parts[0]) ?? "";
    return /^[a-z0-9_]{1,25}$/i.test(channel) ? channel.toLowerCase() : null;
  } catch {
    return null;
  }
}

export async function beginTwitchAuthorization(clientId: string): Promise<void> {
  if (!clientId.trim()) throw new Error("Informe o Client ID da aplicação Twitch.");
  if (!crypto.subtle) throw new Error("A autenticação segura precisa ser iniciada em localhost.");

  const verifier = randomUrlSafe(48);
  const state = randomUrlSafe(24);
  const challengeBytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  const challenge = base64Url(challengeBytes);
  const redirectUri = window.location.origin + window.location.pathname;

  sessionStorage.setItem(STATE_KEY, state);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(REDIRECT_KEY, redirectUri);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId.trim(),
    redirect_uri: redirectUri,
    scope: "user:read:chat",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  window.location.assign("https://id.twitch.tv/oauth2/authorize?" + params.toString());
}

export async function completeTwitchAuthorization(
  clientId: string,
): Promise<TwitchAuthSession | null> {
  const currentUrl = new URL(window.location.href);
  const code = currentUrl.searchParams.get("code");
  const oauthError = currentUrl.searchParams.get("error");

  if (oauthError) {
    sessionStorage.removeItem(STATE_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    sessionStorage.removeItem(REDIRECT_KEY);
    const description = currentUrl.searchParams.get("error_description") ?? oauthError;
    throw new Error("A Twitch não autorizou a conexão: " + description);
  }
  if (!code) return null;

  const expectedState = sessionStorage.getItem(STATE_KEY);
  const returnedState = currentUrl.searchParams.get("state");
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  const redirectUri = sessionStorage.getItem(REDIRECT_KEY);

  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(REDIRECT_KEY);

  if (!expectedState || !returnedState || returnedState !== expectedState) {
    throw new Error("A validação de segurança da Twitch falhou. Tente conectar novamente.");
  }
  if (!verifier || !redirectUri) {
    throw new Error("A sessão de autorização expirou. Tente conectar novamente.");
  }

  const body = new URLSearchParams({
    client_id: clientId.trim(),
    code,
    code_verifier: verifier,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });
  const tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenResponse.ok) throw new Error(await responseError(tokenResponse));
  const tokenData = await tokenResponse.json() as {
    access_token?: string;
    expires_in?: number;
  };

  if (!tokenData.access_token) {
    throw new Error("A Twitch não retornou um token de acesso.");
  }

  const identity = await validateTwitchToken(tokenData.access_token);
  if (!identity.scopes.includes("user:read:chat")) {
    throw new Error("A autorização não concedeu user:read:chat. Autorize novamente.");
  }

  window.history.replaceState({}, document.title, currentUrl.pathname);
  return {
    accessToken: tokenData.access_token,
    expiresIn: tokenData.expires_in ?? identity.expiresIn,
    userId: identity.userId,
    login: identity.login,
  };
}

export async function validateTwitchToken(accessToken: string): Promise<{
  userId: string;
  login: string;
  scopes: string[];
  expiresIn: number;
}> {
  const response = await fetch("https://id.twitch.tv/oauth2/validate", {
    headers: { Authorization: "OAuth " + accessToken },
  });
  if (!response.ok) {
    throw new Error("O token da Twitch expirou ou foi revogado. Conecte novamente.");
  }
  const data = await response.json() as {
    user_id?: string;
    login?: string;
    scopes?: string[];
    expires_in?: number;
  };
  if (!data.user_id || !data.login) {
    throw new Error("A Twitch não retornou a identidade da conta autorizada.");
  }
  return {
    userId: data.user_id,
    login: data.login,
    scopes: data.scopes ?? [],
    expiresIn: data.expires_in ?? 0,
  };
}

export async function getTwitchChannel(
  clientId: string,
  accessToken: string,
  channelLogin: string,
): Promise<TwitchChannel> {
  const params = new URLSearchParams({ login: channelLogin.toLowerCase() });
  const response = await fetch("https://api.twitch.tv/helix/users?" + params.toString(), {
    headers: {
      "Client-Id": clientId,
      Authorization: "Bearer " + accessToken,
    },
  });
  if (!response.ok) throw new Error(await responseError(response));

  const data = await response.json() as {
    data?: Array<{ id: string; login: string; display_name: string }>;
  };
  const channel = data.data?.[0];
  if (!channel?.id) {
    throw new Error("Não encontrei esse canal na Twitch. Confira o link do chat.");
  }
  return {
    id: channel.id,
    login: channel.login,
    displayName: channel.display_name,
  };
}

export function connectTwitchEventSub(
  accessToken: string,
  clientId: string,
  readerUserId: string,
  broadcasterUserId: string,
  channelLogin: string,
  onMessage: (message: TwitchChatMessage) => void,
  onStatus: (status: string) => void,
): WebSocket {
  const socket = new WebSocket("wss://eventsub.wss.twitch.tv/ws");
  const seenMessages = new Set<string>();

  socket.addEventListener("open", () => {
    onStatus("Conectando ao EventSub da Twitch...");
  });

  socket.addEventListener("message", (event: MessageEvent<string>) => {
    let envelope: {
      metadata?: { message_type?: string; message_id?: string };
      payload?: {
        session?: { id?: string; reconnect_url?: string | null };
        subscription?: { status?: string };
        event?: {
          chatter_user_id?: string | null;
          chatter_user_name?: string | null;
          chatter_is_anonymous?: boolean;
          message?: { text?: string };
          badges?: Array<{ set_id?: string }>;
        };
      };
    };
    try {
      envelope = JSON.parse(String(event.data ?? "")) as typeof envelope;
    } catch {
      return;
    }

    const messageType = envelope.metadata?.message_type;
    if (messageType === "session_welcome") {
      const sessionId = envelope.payload?.session?.id;
      if (!sessionId) {
        onStatus("A Twitch abriu uma sessão inválida de EventSub.");
        socket.close();
        return;
      }

      const requestBody = {
        type: "channel.chat.message",
        version: "1",
        condition: {
          broadcaster_user_id: broadcasterUserId,
          user_id: readerUserId,
        },
        transport: {
          method: "websocket",
          session_id: sessionId,
        },
      };

      void fetch("https://api.twitch.tv/helix/eventsub/subscriptions", {
        method: "POST",
        headers: {
          "Client-Id": clientId,
          Authorization: "Bearer " + accessToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      }).then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        onStatus("Conectado ao chat #" + channelLogin.toLowerCase());
      }).catch((error: unknown) => {
        onStatus(error instanceof Error ? error.message : "Não foi possível assinar as mensagens do chat.");
        socket.close();
      });
      return;
    }

    if (messageType === "session_keepalive") return;

    if (messageType === "session_reconnect") {
      onStatus("A Twitch solicitou reconexão. Conecte o chat novamente.");
      socket.close();
      return;
    }

    if (messageType === "revocation") {
      const status = envelope.payload?.subscription?.status ?? "revogada";
      onStatus("A Twitch revogou a leitura do chat (" + status + "). Reconecte para tentar novamente.");
      socket.close();
      return;
    }

    if (messageType !== "notification") return;

    const eventMessageId = envelope.metadata?.message_id;
    if (eventMessageId && seenMessages.has(eventMessageId)) return;
    if (eventMessageId) {
      seenMessages.add(eventMessageId);
      if (seenMessages.size > 5000) seenMessages.clear();
    }

    const chatEvent = envelope.payload?.event;
    const userId = chatEvent?.chatter_user_id;
    const username = chatEvent?.chatter_user_name;
    const text = chatEvent?.message?.text ?? "";
    if (!userId || !username || chatEvent?.chatter_is_anonymous || !text.trim()) return;

    const badges = chatEvent?.badges ?? [];
    const isSub = badges.some((badge) =>
      badge.set_id === "subscriber" || badge.set_id === "founder",
    );

    onMessage({ userId, username, isSub, text });
  });

  socket.addEventListener("error", () => {
    onStatus("Falha na conexão EventSub da Twitch.");
  });
  socket.addEventListener("close", (event: CloseEvent) => {
    if (event.code !== 1000) onStatus("Conexão EventSub encerrada. Clique para reconectar.");
  });

  return socket;
}
