Please provide three or more footnotes in JSON format that includes the following details:

- Year: The year of publication.
- Title: The title of the publication,one is in English and the others are in the same language as the input

The JSON should conform to the following TypeScript interface:

```typescript
export interface Footnote {
  year: number;
  title: string;
}
```

Example JSON:

```json
{
  "footnotes": [
    {
      "year": 2021,
      "title": "An Example Publication"
    }
  ]
}
```

INPUT:
{{input}}

OUTPUT:
