import { describe, expect, jest, test } from "@jest/globals";
import { buildDistribution, createReviewService, recalculateRating, roundRating } from "../../services/reviewService.js";

describe("roundRating", () => {
  test.each([
    [4.666666, 4.67],
    [4.5, 4.5],
    [3.333333, 3.33],
    [5, 5]
  ])("%s → %s", (value, expected) => {
    expect(roundRating(value)).toBe(expected);
  });
});

describe("buildDistribution", () => {
  test("оценки без голосов получают ноль", () => {
    expect(buildDistribution([])).toEqual({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
  });

  test("подставляет число отзывов по каждой оценке", () => {
    const groups = [{ rating: 5, _count: 3 }, { rating: 2, _count: 1 }];
    expect(buildDistribution(groups)).toEqual({ 5: 3, 4: 0, 3: 0, 2: 1, 1: 0 });
  });
});

describe("recalculateRating", () => {
  const fakeDb = (aggregate) => ({
    review: { aggregate: jest.fn().mockResolvedValue(aggregate) },
    course: { update: jest.fn().mockResolvedValue({}) }
  });

  test("без отзывов средняя равна 0, а не null", async () => {
    const db = fakeDb({ _avg: { rating: null }, _count: { _all: 0 } });

    expect(await recalculateRating(db, 7)).toEqual({ ratingAvg: 0, ratingCount: 0 });
    expect(db.course.update).toHaveBeenCalledWith({ where: { id: 7 }, data: { ratingAvg: 0, ratingCount: 0 } });
  });

  test("средняя округляется до двух знаков", async () => {
    const db = fakeDb({ _avg: { rating: 4.333333 }, _count: { _all: 3 } });

    expect(await recalculateRating(db, 1)).toEqual({ ratingAvg: 4.33, ratingCount: 3 });
  });
});

describe("createReviewService", () => {
  test("отзыв скрытого курса без права просмотра — 404", async () => {
    const db = { course: { findUnique: jest.fn().mockResolvedValue({ id: 1, isPublished: false }) } };
    const service = createReviewService({ db });

    await expect(service.list(1, {}, undefined)).rejects.toMatchObject({ status: 404 });
  });

  test("несуществующий курс — 404", async () => {
    const db = { course: { findUnique: jest.fn().mockResolvedValue(null) } };

    await expect(createReviewService({ db }).getOwn(5, { id: 1 })).rejects.toMatchObject({ status: 404 });
  });

  test("без действующей записи отзыв не сохраняется", async () => {
    const db = {
      course: { findUnique: jest.fn().mockResolvedValue({ id: 1, isPublished: true }) },
      enrollment: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn()
    };

    await expect(createReviewService({ db }).saveOwn(1, { id: 2 }, { rating: 5 })).rejects.toMatchObject({ status: 403 });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
