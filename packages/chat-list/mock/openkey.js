class GoogleService {
  successCallback = null;
  failureCallback = null;
  showSuccessToast(message) {
    alert(message);
  }
  withSuccessHandler(fn) {
    this.successCallback = fn;
    return this;
  }
  withFailureHandler(fn) {
    this.failureCallback = fn;
    return this;
  }
  getEmail() {
    this.successCallback('hongyin163@gmail.com');
  }
  sleep() {
    return new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }
  async replaceTaskDataToRow() {
    await this.sleep();
    this.successCallback('');
  }
  async initSheet() {
    await this.sleep();
    this.successCallback('');
  }
  async formTable() {
    await this.sleep();
    this.successCallback('');
  }
  async getHeaderList() {
    await this.sleep();
    this.successCallback(['name', 'age']);
  }
  async AddChart() {
    await this.sleep();
    this.successCallback('');
  }
  async getSheetDataInMarkdown() {
    await this.sleep();
    this.successCallback(`|Year|Revenue|
    |---|---|
    |2001|15930.00$|
    |2002|12766.00$|
    |2003|21893​​.00$|
    |2004|24922.00$|
    |2005|358595.00$|
    |2006|482503.00$|
    |2007|541379.00$|
    |2008|437635.00$|
    |2009|777742.00$|
    |2010|1240346.00$|`);
  }
  async translateSheetByGoogle(sourceLanguage, targetLanguage) {
    await this.sleep();
    this.successCallback('');
  }
  async translateText(text, sourceLanguage, targetLanguage) {
    await this.sleep();
    this.successCallback('hell world');
  }
  async getUserProperty() {
    await this.sleep();
    this.successCallback('hell world');
  }
  async saveUserProperty() {
    await this.sleep();
    this.successCallback('');
  }
}

window.google = {
  script: {
    run: new GoogleService(),
  },
};
