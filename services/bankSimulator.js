// Учебный «банк». Настоящих списаний нет: принимаются только перечисленные тестовые номера.
// В рабочем проекте этот модуль заменяется интеграцией с эквайрингом банка.
export const TEST_CARDS = Object.freeze([
  { number: "4242424242424242", brand: "Visa", result: "Оплата пройдёт", decline: null },
  { number: "5555555555554444", brand: "Mastercard", result: "Оплата пройдёт", decline: null },
  { number: "4000000000000002", brand: "Visa", result: "Банк отклонит", decline: "Банк отклонил операцию" },
  { number: "4000000000009995", brand: "Visa", result: "Нет денег", decline: "На карте недостаточно средств" }
]);

export const findTestCard = (number) => TEST_CARDS.find((card) => card.number === number) ?? null;

// Алгоритм Луна: контрольная сумма номера карты, ловит опечатки.
export function passesLuhn(number) {
  if (!/^\d{12,19}$/.test(number)) return false;

  const sum = [...number].reverse().reduce((total, char, index) => {
    let digit = Number(char) * (index % 2 === 0 ? 1 : 2);
    if (digit > 9) digit -= 9;
    return total + digit;
  }, 0);

  return sum % 10 === 0;
}
