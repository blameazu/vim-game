import { V } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Add keys to the macro being recorded. */
export function registerText(macro: any, text: string): void {
  V.getRegisterController().getRegister(macro.latestRegister).pushText(text);
}
