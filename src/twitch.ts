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

function decodeTag(value: string): string {
  return value
    .replace(/\\s/g, " ")
    .replace(/\\:/g, ";")
    .replace(/\\\\/g, "\\")
    .replace(/\\r/g, "\r")
    .replace(/\\n/g, "\n");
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
    scope: "chat:read",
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
  const tokenData = await tokenResponse.json() as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    message?: string;
  };

  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error(tokenData.message ?? tokenData.error ?? "Não foi possível obter autorização da Twitch.");
  }

  const identity = await validateTwitchToken(tokenData.access_token);
  if (!identity.scopes.includes("chat:read")) {
    throw new Error("A autorização não concedeu a permissão chat:read. Desconecte e autorize novamente.");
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

export function connectTwitchChat(
  accessToken: string,
  login: string,
  channel: string,
  onMessage: (message: TwitchChatMessage) => void,
  onStatus: (status: string) => void,
): WebSocket {
  const socket = new WebSocket("wss://irc-ws.chat.twitch.tv:443");

  socket.addEventListener("open", () => {
    onStatus("Autenticando na Twitch...");
    socket.send("CAP REQ :twitch.tv/tags twitch.tv/commands\r\n");
    socket.send("PASS oauth:" + accessToken + "\r\n");
    socket.send("NICK " + login.toLowerCase() + "\r\n");
  });

  socket.addEventListener("message", (event: MessageEvent<string>) => {
    const payload = String(event.data ?? "");
    payload.split(/\r\n/).filter(Boolean).forEach((line) => {
      if (line.startsWith("PING ")) {
        socket.send("PONG " + line.slice(5) + "\r\n");
        return;
      }

      if (line.includes(" 001 ")) {
        socket.send("JOIN #" + channel.toLowerCase() + "\r\n");
        onStatus("Conectado ao chat #" + channel.toLowerCase());
        return;
      }

      if (
        line.includes(" 464 ") ||
        /login authentication failed|improperly formatted auth/i.test(line)
      ) {
        onStatus("A Twitch recusou a autenticação. Confira a conta e a permissão chat:read.");
        return;
      }
      if (/you are banned from this channel|not allowed to join this channel/i.test(line)) {
        onStatus("A conta autorizada não tem permissão para entrar nesse chat.");
        return;
      }

      const commandIndex = line.indexOf(" PRIVMSG ");
      if (!line.startsWith("@") || commandIndex < 0) return;

      const tagEnd = line.indexOf(" ");
      const messageStart = line.indexOf(" :", commandIndex);
      if (tagEnd < 0 || messageStart < 0) return;

      const tags: Record<string, string> = {};
      line.slice(1, tagEnd).split(";").forEach((entry) => {
        const separator = entry.indexOf("=");
        const key = separator >= 0 ? entry.slice(0, separator) : entry;
        const value = separator >= 0 ? entry.slice(separator + 1) : "";
        tags[key] = decodeTag(value);
      });

      const userId = tags["user-id"];
      if (!userId) return;

      const prefix = line.slice(tagEnd + 1, commandIndex);
      const prefixMatch = prefix.match(/^:([^!]+)!/);
      const username = tags["display-name"] || prefixMatch?.[1] || "Twitch user";
      const badgeNames = (tags.badges ?? "").split(",").map((badge) => badge.split("/")[0]);
      const isSub = tags.subscriber === "1" ||
        badgeNames.includes("subscriber") ||
        badgeNames.includes("founder");

      onMessage({
        userId,
        username,
        isSub,
        text: line.slice(messageStart + 2),
      });
    });
  });

  socket.addEventListener("error", () => {
    onStatus("Falha ao conectar ao chat da Twitch.");
  });
  socket.addEventListener("close", () => {
    onStatus("Chat da Twitch desconectado.");
  });

  return socket;
}
