/** Kept apart from the order rules in schema.ts, so the order form does not carry the server's checks to the visitor's phone. */
type Question = { key: string; visibleWhen?: { field: string; value: string } };

/**
 * The questions of a form that apply, given the answers so far, in their
 * order. A question may be asked only after a certain answer to an earlier
 * one; it then applies only while that earlier question is itself asked. So
 * when "Wood" changes from Teak to Oak, "Kind of teak" goes, and whatever
 * followed from it goes with it. `answerOf` gives the answer to a question by
 * its short name.
 */
export function askedQuestions<F extends Question>(fields: F[], answerOf: (key: string) => string | undefined): F[] {
  const asked = new Set<string>();
  return fields.filter(({ key, visibleWhen }) => {
    const applies = !visibleWhen || (asked.has(visibleWhen.field) && answerOf(visibleWhen.field) === visibleWhen.value);
    if (applies) asked.add(key);
    return applies;
  });
}
