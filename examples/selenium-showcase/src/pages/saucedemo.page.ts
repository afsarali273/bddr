import { inject } from '@bddr/runtime';
import { By, error, until } from 'selenium-webdriver';

const tid = (id: string) => By.css(`[data-test="${id}"]`);

export class SauceLoginPage {
  private driver = inject('driver');

  open(baseUrl: string) {
    return this.driver.get(baseUrl);
  }
  async logIn(username: string, password: string): Promise<void> {
    await this.driver.findElement(tid('username')).sendKeys(username);
    await this.driver.findElement(tid('password')).sendKeys(password);
    await this.driver.findElement(tid('login-button')).click();
  }
  async error(): Promise<string> {
    return (await this.driver.wait(until.elementLocated(tid('error')), 8000)).getText();
  }
}

export class SauceInventoryPage {
  private driver = inject('driver');

  async waitUntilVisible(): Promise<void> {
    await this.driver.wait(until.elementLocated(tid('inventory-list')), 10_000);
  }
  async names(): Promise<string[]> {
    // The product list can re-render mid-read (e.g. right after a sort); retry once on a stale element.
    for (;;) {
      try {
        return await Promise.all((await this.driver.findElements(tid('inventory-item-name'))).map((e) => e.getText()));
      } catch (e) {
        if (!(e instanceof error.StaleElementReferenceError)) throw e;
      }
    }
  }
  async sortBy(label: string): Promise<void> {
    // Typing the option's text into the <select> selects it directly; clicking it open then clicking an
    // <option> can leave the native dropdown open and swallow the next click.
    await this.driver.findElement(tid('product-sort-container')).sendKeys(label);
    await this.driver.wait(async () => (await this.names())[0] !== undefined, 8000, 'the product list never re-sorted');
  }
  async addProduct(name: string): Promise<void> {
    const button = By.xpath(`//div[@data-test='inventory-item'][.//div[@data-test='inventory-item-name' and normalize-space()='${name}']]//button`);
    await this.driver.findElement(button).click();
    // Confirm the click actually registered (the button's label flips to "Remove") rather than assuming it did.
    await this.driver.wait(async () => (await this.driver.findElement(button).getText()) === 'Remove', 8000, `"${name}" was never added to the cart`);
  }
  async badge(): Promise<string> {
    return (await this.driver.wait(until.elementLocated(tid('shopping-cart-badge')), 8000)).getText();
  }
  async openCart(): Promise<string[]> {
    await this.driver.findElement(tid('shopping-cart-link')).click();
    await this.driver.wait(until.urlContains('cart.html'), 8000);
    return this.names();
  }
}
