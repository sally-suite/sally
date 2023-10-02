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
    this.successCallback(['Year', 'Revenue']);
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
    this.successCallback(text);
  }
  async setFormulaInRange(formula) {
    await this.sleep();
    this.successCallback('');
  }
  async transposeTable() {
    await this.sleep();
    this.successCallback('');
  }
  async getSheetDataInJson() {
    await this.sleep();
    this.successCallback([
      [
        '指标',
        '居民消费价格指数(上年=100)',
        '城市居民消费价格指数(上年=100)',
        '农村居民消费价格指数(上年=100)',
        '商品零售价格指数(上年=100)',
        '工业生产者出厂价格指数(上年=100)',
        '工业生产者购进价格指数(上年=100)',
      ],
      ['2022年', 102, 102, 102, 102.7, 104.1, 106.1],
      ['2021年', 100.9, 101, 100.7, 101.6, 108.1, 111],
      ['2020年', 102.5, 102.3, 103, 101.4, 98.2, 97.7],
      ['2019年', 102.9, 102.8, 103.2, 102, 99.7, 99.3],
      ['2018年', 102.1, 102.1, 102.1, 101.9, 103.5, 104.1],
      ['2017年', 101.6, 101.7, 101.3, 101.1, 106.3, 108.1],
      ['2016年', 102, 102.1, 101.9, 100.7, 98.6, 98],
      ['2015年', 101.4, 101.5, 101.3, 100.1, 94.8, 93.9],
      ['2014年', 102, 102.1, 101.8, 101, 98.1, 97.8],
      ['2013年', 102.6, 102.6, 102.8, 101.4, 98.1, 98],
    ]);
  }
  async setSheetDataInJson() {
    await this.sleep();
    this.successCallback('');
  }
  async editSheetByGpt() {
    await this.sleep();
    this.failureCallback('异常信息');
  }
  async chat() {
    await this.sleep();
    this.failureCallback('异常信息');
  }
  async checkUser() {
    await this.sleep();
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
