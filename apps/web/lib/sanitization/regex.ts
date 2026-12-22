export const EMAIL_RE = /[\w.+\-]+@[\w-]+\.[\w.-]+/g;

export const JWT_RE = /\beyJ[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\b/g;

export const UUID_RE =
  /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;

export const URL_QUERY_OR_FRAGMENT_RE =
  /(?<=\/[^\s?#"<>]*[?#])(?:(?!(?::\d+:\d+)?\)?(?:[\s"<>]|$))[^\s"<>])+/g;

export const URL_CREDENTIAL_RE =
  /(?<=[?&#](?:code|token|token_hash|access_token|refresh_token)=)["<]?[^\s&#"<>]+/gi;
