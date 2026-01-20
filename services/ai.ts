
import { GoogleGenAI } from "@google/genai";

// Initialization following @google/genai guidelines
const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
};

export const generateBriefing = async (score: number, wave: number, survivedTime: number): Promise<string> => {
  const ai = getClient();
  if (!ai) {
    return "Sistemas de comunicação offline. Conecte a chave da API para análises táticas.";
  }

  try {
    const prompt = `
      Você é um comandante de frota espacial sci-fi 'hardcore' e sério.
      O piloto acabou de terminar uma simulação de batalha.
      Dados da missão:
      - Pontuação: ${score}
      - Onda alcançada: ${wave}
      - Tempo de sobrevivência: ${Math.floor(survivedTime)} segundos.

      Gere uma mensagem curta (máximo 2 frases) de avaliação tática em Português.
      Se a pontuação for baixa, seja severo mas encorajador.
      Se a pontuação for alta, elogie a precisão letal.
      Use termos militares futuristas.
    `;

    // Always use ai.models.generateContent directly
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });

    // Access .text property directly (not a method)
    return response.text || "Transmissão interrompida...";
  } catch (error) {
    console.error("AI Generation Error:", error);
    return "Erro ao estabelecer link com o comando estelar.";
  }
};

export const generateMissionIntro = async (): Promise<string> => {
  const ai = getClient();
  if (!ai) return "Prepare-se, piloto. Inimigos detectados no setor.";

  try {
    const prompt = `
      Gere uma frase curta e intensa de "Início de Missão" para um piloto de nave de combate arcade.
      Estilo: Cyberpunk / Sci-fi Neon.
      Idioma: Português.
    `;

    // Always use ai.models.generateContent directly
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    // Access .text property directly
    return response.text || "Sistemas online. Boa sorte.";
  } catch (e) {
    return "Sistemas de combate ativos.";
  }
};
