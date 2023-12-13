// const readline = require('readline');
// const rl = readline.createInterface({
//    input: process.stdin,
//    output: process.stdout
// });
// rl.on('line', function(data){
//    console.log(data);
// })
// console.log("Hello World!");

function req(num) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(num);
    }, 1000);
  });
}

function scheduler(max) {
  // ------你的代码
  const num = max;
  const queue = [];
  const results = {};
  async function worker() {
    while (queue.length > 0) {
      const item = queue.shift();
      const result = await req(item);
      console.log(result);
      results[item] = result;
    }
  }
  let status = "init";
  async function start() {
    if (status == "running") {
      return;
    }
    status = "running";
    for (let i = 0; i < max; i++) {
      await worker();
    }
  }
  async function getResult(req) {
    console.log(results);
    if (results[req]) {
      return results[req];
    }
  }
  async function sleep() {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve();
      }, 1000);
    });
  }
  return async function (request) {
    if (queue.length == 0) {
      status = "init";
    }
    queue.push(request);
    start();
    while (true) {
      const result = await getResult(request);
      if (!result) {
        await sleep();
        continue;
      }
      return result;
    }
  };
}

const item = scheduler(3);
item(1).then((res) => {
  console.log(`1:${res}`);
});
item(2).then((res) => {
  console.log(`2:${res}`);
});
item(3).then((res) => {
  console.log(`3:${res}`);
});
