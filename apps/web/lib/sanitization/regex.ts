export const EMAIL_RE = /[\w.+\-]{1,64}@[\w-]+\.[\w.-]+/g;

export const JWT_RE = /\beyJ[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\b/g;

export const SUPABASE_SECRET_KEY_RE = /\bsb_secret_[\w-]+/g;

export const LINK_TOKEN_RE = /(?<=\btoken_hash=)["<]?[^\s&#"<>]+/gi;

export const INVITATION_CODE_RE = /(?:(?<![0-9a-f])|(?<=%[0-9a-f]{2}))[0-9a-f]{64}(?![0-9a-f])/gi;

export const CARD_LIKE_RE =
  /(?<![\w-])(?:\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}|3[47]\d{2}([ -]?)\d{6}\2\d{5})(?!\w)/g;

export const UUID_RE =
  /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;

export const PUBLIC_ID_RE = /\b(?:user|org)_[1-9A-HJ-NP-Za-km-z]{16}\b/g;

export const IPV4_RE =
  /(?<![\d.]|[a-z]\/)(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?!\.?\d)/gi;

export const IPV6_RE =
  /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?|::[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)(?![\w:])/gi;

export const URL_QUERY_OR_FRAGMENT_RE =
  /(?<=\/[^\s?#"<>]*[?#])(?:(?!(?::\d+:\d+)?\)?(?:[\s"<>]|$))[^\s"<>])+/g;

export const URL_CREDENTIAL_RE =
  /(?<=[?&#](?:code|token|token_hash|access_token|refresh_token)=)["<]?[^\s&#"<>]+/gi;

export const REFUSED_BY_POSTGRES_RE = /[\0\p{Surrogate}]/gu;
