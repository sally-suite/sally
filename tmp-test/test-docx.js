const docx = require("docx");
const fs = require("fs");

const doc = new docx.Document({
    comments: {
        children: [
            {
                id: 1,
                author: "Alice",
                date: new Date(),
                children: [
                    new docx.Paragraph("Comment 1 text")
                ]
            },
            {
                id: 2,
                author: "Bob",
                date: new Date(),
                replyTo: 1,
                children: [
                    new docx.Paragraph("Reply to comment 1")
                ]
            }
        ]
    },
    sections: [
        {
            children: [
                new docx.Paragraph({
                    children: [
                        new docx.TextRun({
                            text: "Hello World",
                            comment: 1,
                        }),
                    ],
                }),
            ],
        },
    ],
});

docx.Packer.toBuffer(doc).then((buffer) => {
    fs.writeFileSync("/tmp/MyDocument.docx", buffer);
    console.log("Done");
});
