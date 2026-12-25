/** Code in a text stands between backticks. What has a backtick in it stands between two, with a space: `` ci` ``. */
const SPAN = /`` (.+?) ``|`([^`]+)`/;

/** The text in pieces: every second one is code. */
export const codeParts = (text: string): string[] => {
  const pieces = text.split(SPAN);
  const out = [pieces[0]!];
  for (let i = 1; i < pieces.length; i += 3) out.push((pieces[i] ?? pieces[i + 1])!, pieces[i + 2]!);
  return out;
};

export const codeSpans = (text: string): string[] => codeParts(text).filter((_, i) => i % 2 === 1);

/** A command or keys as code in a text. */
export const asCode = (keys: string): string => (keys.includes('`') ? `\`\` ${keys} \`\`` : `\`${keys}\``);
