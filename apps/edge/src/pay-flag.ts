// 1.17.7 (audit A1176-L1): the ONE reader of PAY_VIA_CONSOLE. Every place that asks "are payments made in the console?" uses this, so a mistyped value
// (e.g. "true") means the same thing everywhere: payments are in the console. Only "0" (written) is the declared free-only/own-checkout choice; unset = the old rollback path.
export const payViaConsoleOn = (env: { PAY_VIA_CONSOLE?: string } | undefined | null): boolean => !!env && env.PAY_VIA_CONSOLE !== undefined && env.PAY_VIA_CONSOLE !== "0";
