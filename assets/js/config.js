/* Runtime configuration for the portfolio.
 *
 * Web3Forms access keys are client-side relay credentials by design — the
 * form posts straight from the visitor's browser to api.web3forms.com.
 * Keeping the key here (rather than inline in main.js) means it can be
 * rotated or replaced without touching application logic.
 *
 * The key below routes messages to the inbox this project was configured with.
 */
window.PORTFOLIO_CONFIG = {
  web3formsAccessKey: '0e7bee42-b7f5-4c50-bed8-a72d295caec8',
};
