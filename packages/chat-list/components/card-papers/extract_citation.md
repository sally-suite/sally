Help me extract footer information based on publication information,output the information in JSON format.

RULES:

- If not found field info, set data field to empty string.
- Only output json, no other text.
- If there is an ellipsis, you need to complete the journal or book name

PUBLICATION:
{{input}}

INPUT SAMPLE:
C Preiksaitis, N Ashenburg, G Bunney… - JMIR medical …, 2024 - medinform.jmir.org

OUTPUT SAMPLE:

```json
{
  "authors": [
    {
      "lastName": "Preiksaitis",
      "initials": "C."
    },
    {
      "lastName": "Ashenburg",
      "initials": "N."
    },
    {
      "lastName": "Bunney",
      "initials": "G."
    }
  ],
  "year": 2024,
  "journal_or_book": {
    "name": "JMIR Medical Informatics"
  }
}
```

OUTPUT:
