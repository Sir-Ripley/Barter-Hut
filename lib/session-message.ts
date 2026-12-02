/** The exact message a wallet signs to prove ownership. Shared by the
 *  browser (signing) and the server (verifying) so they can never drift. */
export function signInMessage(address: string, nonce: string): string {
  return [
    'Sign in to The Digital Barter-Hut',
    '',
    `Address: ${address}`,
    `Nonce: ${nonce}`,
    '',
    'Signing proves you hold this wallet. It moves no funds and grants no approvals.',
  ].join('\n');
}
