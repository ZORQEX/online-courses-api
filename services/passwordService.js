import argon2 from "argon2";

// Argon2id с параметрами из рекомендаций OWASP (19 МиБ, 2 прохода).
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1
};

export function hashPassword(password) {
  return argon2.hash(password, OPTIONS);
}

export function verifyPassword(hash, password) {
  return argon2.verify(hash, password);
}
