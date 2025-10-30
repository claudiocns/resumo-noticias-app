import { Handler } from "@netlify/functions";
import { GoogleGenAI } from "@google/genai";
import type { NewsArticle } from '../../types';

const handler: Handler = async (event, context) => {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method Not Allowed' }),
    };
  }

  const { topic } = JSON.parse(event.body || '{}');

  if (!topic) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Topic is required' }),
    };
  }
  
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
        statusCode: 500,
        body: JSON.stringify({ error: 'API key is not configured on the server.' }),
    };
  }

  const ai = new GoogleGenAI({ apiKey });

  try {
    const prompt = `Busque as notícias mais recentes e relevantes sobre "${topic}". 
Para cada notícia encontrada, formate a saída estritamente da seguinte maneira, usando "%%" como separador entre as notícias. Não adicione nenhuma introdução, cabeçalho, rodapé ou conclusão, apenas a lista de notícias no formato especificado.

Título: [O título da notícia]
Resumo: [Um resumo conciso da notícia em português cobrindo os pontos principais]
Link: [A URL completa da notícia original]
%%`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const responseText = response.text;
    if (!responseText) {
        return {
            statusCode: 200,
            body: JSON.stringify([]),
        };
    }

    const articles: NewsArticle[] = [];
    const articleBlocks = responseText.split('%%').filter(block => block.trim() !== '');

    for (const block of articleBlocks) {
        const titleLine = block.split('\n').find(l => l.startsWith('Título:'));
        const linkLine = block.split('\n').find(l => l.startsWith('Link:'));
        
        const title = titleLine?.substring('Título:'.length).trim();
        const url = linkLine?.substring('Link:'.length).trim();

        const summaryStartIndex = block.indexOf('Resumo:') + 'Resumo:'.length;
        const summaryEndIndex = block.indexOf('Link:');

        if (title && url && summaryStartIndex > -1 && summaryEndIndex > -1 && summaryStartIndex < summaryEndIndex) {
            const summary = block.substring(summaryStartIndex, summaryEndIndex).trim();
            articles.push({ title, summary, url });
        }
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(articles),
    };
  } catch (error) {
    console.error("Error in Netlify function:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Failed to communicate with the Gemini API." }),
    };
  }
};

export { handler };