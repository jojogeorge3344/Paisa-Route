// The slice of Google Identity Services (token client) that auth/google.ts uses.
export interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(opts?: { prompt?: string; login_hint?: string }): void;
}

declare global {
  // eslint-disable-next-line no-var
  var google: {
    accounts: {
      oauth2: {
        initTokenClient(cfg: {
          client_id: string;
          scope: string;
          prompt?: string;
          callback: (resp: TokenResponse) => void;
          error_callback?: (e: { type: string }) => void;
        }): TokenClient;
        hasGrantedAllScopes(resp: TokenResponse, ...scopes: string[]): boolean;
        revoke(token: string, done?: () => void): void;
      };
    };
  };
}
