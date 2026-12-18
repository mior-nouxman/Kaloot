import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, Schema } from '@google/genai';
import pdf from 'pdf-parse';
import officeParser from 'officeparser';

const ai = new GoogleGenAI();

const quizResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Concise quiz title based on the slides.' },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: 'Short question for a projector screen.' },
          options: { type: Type.ARRAY, description: 'Exactly 4 short answer choices.', items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER, description: '0-based index (0, 1, 2, or 3).' },
          timeLimit: { type: Type.INTEGER, description: 'Seconds (15, 20, or 30).' },
        },
        required: ['question', 'options', 'correctIndex', 'timeLimit'],
      },
    },
  },
  required: ['title', 'questions'],
};

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const questionCount = Number(formData.get('questionCount')) || 10;

    if (!file) return NextResponse.json({ error: 'No file uploaded.' }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = file.name.toLowerCase();
    let extractedText = '';

    if (fileName.endsWith('.pdf')) {
      const pdfData = await pdf(buffer);
      extractedText = pdfData.text;
    } else if (fileName.endsWith('.pptx')) {
      extractedText = await officeParser.parseOfficeAsync(buffer);
    } else {
      return NextResponse.json({ error: 'Upload a .pdf or .pptx file.' }, { status: 400 });
    }

    if (!extractedText || extractedText.trim().length < 50) {
      return NextResponse.json({ error: 'Not enough selectable text found in slides.' }, { status: 422 });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Generate ${questionCount} engaging Kahoot-style multiple-choice questions based ONLY on these slides. Keep questions and the 4 options punchy and concise.\n\nSlides:\n"""${extractedText.slice(0, 60000)}"""`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: quizResponseSchema,
        temperature: 0.4,
      },
    });

    if (!response.text) throw new Error('Empty response from Gemini API.');
    return NextResponse.json(JSON.parse(response.text));
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to generate quiz.' }, { status: 500 });
  }
}
