/**
 * Tool definitions for Paper Search MCP.
 * Standalone version - no MCP SDK dependency.
 */

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
}

export const TOOLS: ToolDefinition[] = [
  {
    name: 'search_papers',
    description: 'Search academic papers from multiple sources including arXiv and Crossref. API-key platforms are currently disabled.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        platform: {
          type: 'string',
          enum: [
            'arxiv',
            'pubmed',
            'biorxiv',
            'medrxiv',
            'semantic',
            'iacr',
            'googlescholar',
            'scholar',
            'scihub',
            'crossref',
            'all'
          ],
          description:
            'Platform to search (default: crossref). Options: arxiv, pubmed, biorxiv, medrxiv, semantic, iacr, googlescholar/scholar, scihub, crossref, or all. API-key platforms Web of Science, ScienceDirect, Springer, Wiley, and Scopus are currently disabled for search. Note: Wiley is only supported via download_paper by DOI.'
        },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 100,
          description: 'Maximum number of results to return'
        },
        year: { type: 'string', description: 'Year filter (e.g., "2023", "2020-2023", "2020-")' },
        author: { type: 'string', description: 'Author name filter' },
        journal: { type: 'string', description: 'Journal name filter' },
        category: { type: 'string', description: 'Category filter (e.g., cs.AI for arXiv)' },
        days: {
          type: 'number',
          description: 'Number of days to search back (bioRxiv/medRxiv only)'
        },
        fetchDetails: {
          type: 'boolean',
          description: 'Fetch detailed information (IACR only)'
        },
        fieldsOfStudy: {
          type: 'array',
          items: { type: 'string' },
          description: 'Fields of study filter (Semantic Scholar only)'
        },
        sortBy: {
          type: 'string',
          enum: ['relevance', 'date', 'citations'],
          description: 'Sort results by relevance, date, or citations'
        },
        sortOrder: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order: ascending or descending'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'search_arxiv',
    description: 'Search academic papers specifically from arXiv preprint server',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 50,
          description: 'Maximum number of results to return'
        },
        category: { type: 'string', description: 'arXiv category filter (e.g., cs.AI, physics.gen-ph)' },
        author: { type: 'string', description: 'Author name filter' },
        year: { type: 'string', description: 'Year filter (e.g., "2023", "2020-2023")' },
        sortBy: {
          type: 'string',
          enum: ['relevance', 'date', 'citations'],
          description: 'Sort results by field'
        },
        sortOrder: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order: ascending or descending'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'search_pubmed',
    description: 'Search biomedical literature from PubMed/MEDLINE database using NCBI E-utilities API',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 100,
          description: 'Maximum number of results to return'
        },
        year: { type: 'string', description: 'Publication year filter (e.g., "2023", "2020-2023")' },
        author: { type: 'string', description: 'Author name filter' },
        journal: { type: 'string', description: 'Journal name filter' },
        publicationType: {
          type: 'array',
          items: { type: 'string' },
          description: 'Publication type filter (e.g., ["Journal Article", "Review"])'
        },
        sortBy: {
          type: 'string',
          enum: ['relevance', 'date'],
          description: 'Sort results by relevance or date'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'search_biorxiv',
    description: 'Search bioRxiv preprint server for biology papers',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 100,
          description: 'Maximum number of results to return'
        },
        days: {
          type: 'number',
          description: 'Number of days to search back (default: 30)'
        },
        category: { type: 'string', description: 'Category filter (e.g., neuroscience, genomics)' }
      },
      required: ['query']
    }
  },
  {
    name: 'search_medrxiv',
    description: 'Search medRxiv preprint server for medical papers',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 100,
          description: 'Maximum number of results to return'
        },
        days: {
          type: 'number',
          description: 'Number of days to search back (default: 30)'
        },
        category: { type: 'string', description: 'Category filter (e.g., infectious_diseases, epidemiology)' }
      },
      required: ['query']
    }
  },
  {
    name: 'search_semantic_scholar',
    description: 'Search Semantic Scholar for academic papers with citation data',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 100,
          description: 'Maximum number of results to return'
        },
        year: { type: 'string', description: 'Year filter (e.g., "2023", "2020-2023")' },
        fieldsOfStudy: {
          type: 'array',
          items: { type: 'string' },
          description: 'Fields of study filter (e.g., ["Computer Science", "Biology"])'
        }
      },
      required: ['query']
    }
  },
    {
      name: 'search_iacr',
      description: 'Search IACR ePrint Archive for cryptography papers',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query string' },
          maxResults: {
            type: 'number',
            minimum: 1,
            maximum: 50,
            description: 'Maximum number of results to return'
          },
          fetchDetails: {
            type: 'boolean',
            description: 'Fetch detailed information for each paper (slower)'
          }
        },
        required: ['query']
      }
    },
    {
      name: 'download_paper',
      description: 'Download PDF of a paper from supported platforms (arXiv, bioRxiv, medRxiv, Semantic Scholar, IACR, Sci-Hub, Springer, Wiley)',
      inputSchema: {
        type: 'object',
        properties: {
          paperId: {
            type: 'string',
            description: 'Paper identifier (DOI, arXiv ID, or platform-specific ID)'
          },
          platform: {
            type: 'string',
            enum: ['arxiv', 'biorxiv', 'medrxiv', 'semantic', 'iacr', 'scihub', 'springer', 'wiley'],
            description: 'Platform to download from'
          },
          savePath: {
            type: 'string',
            description: 'Directory to save the PDF file, relative to the project directory (default: ./downloads). Leave empty to download into the project directory.'
          }
        },
        required: ['paperId', 'platform']
      }
    },
    {
      name: 'search_google_scholar',
    description: 'Search Google Scholar for academic papers using web scraping',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 20,
          description: 'Maximum number of results to return'
        },
        yearLow: {
          type: 'number',
          description: 'Earliest publication year'
        },
        yearHigh: {
          type: 'number',
          description: 'Latest publication year'
        },
        author: {
          type: 'string',
          description: 'Author name filter'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'get_paper_by_doi',
    description: 'Retrieve paper information using DOI from available platforms',
    inputSchema: {
      type: 'object',
      properties: {
        doi: { type: 'string', description: 'DOI (Digital Object Identifier)' },
        platform: {
          type: 'string',
          enum: ['arxiv', 'webofscience', 'all'],
          description: 'Platform to search'
        }
      },
      required: ['doi']
    }
  },
  {
    name: 'search_scihub',
    description:
      'Search and download papers from Sci-Hub using DOI or paper URL. Automatically detects and uses the fastest available mirror.',
    inputSchema: {
      type: 'object',
      properties: {
        doiOrUrl: {
          type: 'string',
          description: 'DOI (e.g., "10.1038/nature12373") or full paper URL'
        },
        downloadPdf: {
          type: 'boolean',
          description: 'Whether to download the PDF file',
          default: false
        },
        savePath: {
          type: 'string',
          description: 'Directory to save the PDF file (if downloadPdf is true), relative to the project directory (default: ./downloads).'
        }
      },
      required: ['doiOrUrl']
    }
  },
  {
    name: 'check_scihub_mirrors',
    description: 'Check the health status of all Sci-Hub mirror sites',
    inputSchema: {
      type: 'object',
      properties: {
        forceCheck: {
          type: 'boolean',
          description: 'Force a fresh health check even if recent data exists',
          default: false
        }
      }
    }
  },
  {
    name: 'get_platform_status',
    description: 'Check the status and capabilities of available academic platforms',
    inputSchema: {
      type: 'object',
      properties: {
        validate: {
          type: 'boolean',
          description:
            'Whether to validate configured API keys by making a real request (may trigger rate limits). Default: false.'
        }
      }
    }
  },
  {
    name: 'search_crossref',
    description:
      'Search academic papers from Crossref database. Free API with extensive scholarly metadata coverage across publishers.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' },
        maxResults: {
          type: 'number',
          minimum: 1,
          maximum: 100,
          description: 'Maximum number of results to return'
        },
        year: { type: 'string', description: 'Year filter (e.g., "2023", "2020-2023")' },
        author: { type: 'string', description: 'Author name filter' },
        sortBy: {
          type: 'string',
          enum: ['relevance', 'date', 'citations'],
          description: 'Sort results by relevance, date, or citations'
        },
        sortOrder: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order: ascending or descending'
        }
      },
      required: ['query']
    }
  }
];