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
  async AddChart() {
    await this.sleep();
    this.successCallback('');
  }
  async translateSheetByGoogle(sourceLanguage, targetLanguage) {
    await this.sleep();
    this.successCallback('');
  }
  async translateText(text, sourceLanguage, targetLanguage) {
    await this.sleep();
    this.successCallback('hell world');
  }
  async checkUser() {
    // await this.sleep();
    this.successCallback({
      state: 'paid',
      email: 'hongyin163@gmail.com',
      order: null,
      version: 'basic',
      gpt: 0,
      exp: Date.now(),
      gptLimit: 4,
      noApiKey: true,
    });
  }
}

window.google = {
  script: {
    run: new GoogleService(),
  },
};
