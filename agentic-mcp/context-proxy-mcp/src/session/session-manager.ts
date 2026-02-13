type SessionState = {
  currentContext: string | null;
  createdAt: number;
  updatedAt: number;
};

export class SessionManager {
  private readonly sessions = new Map<string, SessionState>();
  private readonly defaultContext: string | null;

  public constructor(defaultContext: string | null = null) {
    this.defaultContext = defaultContext;
  }

  public ensureSession(sessionId: string): SessionState {
    const existing = this.sessions.get(sessionId);
    if (existing) {
      return existing;
    }

    const now = Date.now();
    const state: SessionState = {
      currentContext: this.defaultContext,
      createdAt: now,
      updatedAt: now,
    };

    this.sessions.set(sessionId, state);
    return state;
  }

  public deleteSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  public getCurrentContext(sessionId: string): string | null {
    const session = this.ensureSession(sessionId);
    return session.currentContext;
  }

  public setCurrentContext(sessionId: string, contextName: string): void {
    const session = this.ensureSession(sessionId);
    session.currentContext = contextName;
    session.updatedAt = Date.now();
  }
}
