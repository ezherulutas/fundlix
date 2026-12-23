import { encodeOwnerRequestFrame } from '../human/owner-request.mts';
export { currentOwnerRequest } from '../human/owner-request.mts';

export const MAX_OWNER_HISTORY_TURNS = 4;
export const MAX_OWNER_HISTORY_CANDIDATES = 12;

function prefixBytes(text: string, limit: number) {
  let bytes = 0,
    end = 0;
  for (const char of text) {
    bytes += Buffer.byteLength(char);
    if (bytes > limit) break;
    end += char.length;
  }
  return text.slice(0, end);
}

type OwnerTurn = { question: string; answer: string };
type ContextTurn = OwnerTurn & { questionTruncated: boolean; answerTruncated: boolean };
export function buildOwnerFollowupQuestion(request: string, turns: readonly OwnerTurn[]) {
  const previousTurns: ContextTurn[] = [];
  const frame = () => encodeOwnerRequestFrame(request, previousTurns);
  for (const turn of turns.slice(-MAX_OWNER_HISTORY_TURNS).reverse()) {
    const question = prefixBytes(turn.question, 600);
    const answer = prefixBytes(turn.answer, 1400);
    previousTurns.unshift({
      question,
      answer,
      questionTruncated: question !== turn.question,
      answerTruncated: answer !== turn.answer
    });
    if (
      Buffer.byteLength(frame()) > 16000 ||
      Buffer.byteLength(JSON.stringify(previousTurns)) > 3500
    ) {
      previousTurns.shift();
      break;
    }
  }
  return previousTurns.length ? frame() : request;
}
