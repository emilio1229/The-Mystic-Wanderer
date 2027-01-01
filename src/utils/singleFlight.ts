export class SingleFlight {
  private readonly pending = new Map<string, Promise<unknown>>();

  run<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const existing = this.pending.get(key);
    if (existing) return existing as Promise<T>;

    const pending = Promise.resolve().then(operation);
    this.pending.set(key, pending);
    void pending.then(
      () => { if (this.pending.get(key) === pending) this.pending.delete(key); },
      () => { if (this.pending.get(key) === pending) this.pending.delete(key); }
    );
    return pending;
  }
}
