// STORMS360 — fixed bootstrap identities
export const SCHOOL_ID = "SK_ABANG_GESA";

export const BOOTSTRAP_ADMIN_UIDS = Object.freeze([
  "hheqLcxrMmdji7tC0uJDWloyN3l2",
  "14W1wmsBvlNiKJLqZDFAGz6r9Tl2"
]);

export const isBootstrapAdmin = (uid) =>
  BOOTSTRAP_ADMIN_UIDS.includes(uid);
