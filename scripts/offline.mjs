// All external clients in the review and catalog code use fetch. Tests inject their own clients.
globalThis.fetch = async () => {
  throw new Error("Network fetch is disabled during offline checks");
};
