function testInsertTaskDataArrayAfterRow1() {
  insertTaskDataArrayAfterRow(12, [
    "testInsertTask",
    "[FE][Tech]Listing QC、Censor 接入 MDAP",
    "2021-10-26T16:00:00.000Z",
    "2021-11-17T16:00:00.000Z",
    "Reviewing",
    "",
    "",
    "SPML-304",
    "PM",
    "Li Hongyin",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    ""
  ])
}

function testInsertTaskDataArrayAfterRow2() {
  insertTaskDataArrayAfterRow(377, [
      [
        null,
        "[tech design][QA][CP]Support \"Shop\" Scope测试方案",
        null,
        null,
        "Closed",
        null,
        null,
        "SPML-1640",
        "QA",
        "Fan Li",
        "0.5",
        "null"
      ],
      [
        null,
        "[QA][CP]Support \"Shop\" Scope测试用例",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1641",
        "QA",
        "Fan Li",
        "1",
        "2021-11-30"
      ],
      [
        null,
        "[QA][CP]Support \"Shop\" Scope整体流程测试",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1642",
        "QA",
        "Yifei Zhang",
        "2",
        "2021-12-10"
      ],
      [
        null,
        "[QA][CP]Support \"Shop\" Scope历史数据脚本测试",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1643",
        "QA",
        "Yifei Zhang",
        "1",
        "2021-12-14"
      ],
      [
        null,
        "[tech design][BE] 方案设计",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1674",
        "BE",
        "Yubin Huang",
        "1",
        "2021-12-01"
      ],
      [
        null,
        "[BE] admin 新增 shop scope 配置",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1676",
        "BE",
        "Yuping Liu",
        "1",
        "2021-12-06"
      ],
      [
        null,
        "[BE] downstream 兼容 shop scope",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1677",
        "BE",
        "Yuping Liu",
        "0.5",
        "2021-12-07"
      ],
      [
        null,
        "[BE] traffic hub 兼容 shop scope",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1678",
        "BE",
        "Yuping Liu",
        "0.5",
        "2021-12-07"
      ],
      [
        null,
        "[BE] downstream batchloader 脚本功能验证",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-1683",
        "BE",
        "Yuping Liu",
        "2",
        "2021-12-13"
      ],
      [
        null,
        "[QA] Familiar with Support New shop scope feature",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-2425",
        "QA",
        "Yifei Zhang",
        "1",
        "2021-12-08"
      ],
      [
        null,
        "[FE]对应文案修改",
        null,
        null,
        "Done",
        null,
        null,
        "SPML-2553",
        "FE",
        "bin.chen",
        "0.5",
        "null"
      ]
    ]
  )
}

function testActivateRows() {
  activateRows([101,105,106,107])
}
