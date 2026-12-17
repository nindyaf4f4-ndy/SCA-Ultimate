import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

function getLocalExplanation(title: string, value: string, mkGroup: string, personalityName: string, personalityCode: string) {
    let contextDesc = '';
    if (title === 'Sumber Stimuli') {
        contextDesc = `Sebagai pemilik Mesin Kecerdasan **${mkGroup}** (${personalityName} / ${personalityCode}) dengan sumber stimuli **"${value}"**, sistem saraf dan sensorik Anda terprogram untuk merespons masukan dari sumber tersebut secara natural. Hal ini menentukan bagaimana energi mental Anda terisi dan bagaimana Anda menangkap sinyal dari luar atau dalam diri secara optimal.`;
    } else if (title === 'Falsafah Hidup') {
        contextDesc = `Falsafah hidup **"${value}"** bagi **${mkGroup}** (${personalityName} / ${personalityCode}) merupakan prinsip dasar motivasi eksistensial yang membimbing arah pengambilan keputusan dan cara pandang Anda terhadap tantangan hidup maupun pencapaian tujuan.`;
    } else if (title === 'Motivasi') {
        contextDesc = `Dorongan motivasi **"${value}"** adalah pemantik utama yang menggerakkan potensi terbesar Anda. Ketika Anda berada dalam lingkungan atau situasi yang mendukung aspek ini, produktivitas dan antusiasme Anda akan meningkat secara drastis.`;
    } else if (title === 'Pemicu Belajar') {
        contextDesc = `Pemicu belajar **"${value}"** adalah metode paling efektif bagi **${mkGroup}** (${personalityName} / ${personalityCode}) dalam menyerap informasi baru, membangun memori jangka panjang, serta menguasai keterampilan secara efisien tanpa mengalami kejenuhan.`;
    } else {
        contextDesc = `Aspek **${title}** dengan nilai **"${value}"** merupakan bagian integral dari cetak biru genetik STIFIn Anda (${mkGroup} - ${personalityName}).`;
    }

    return `Penjelasan Mendalam Aspek ${title}: "${value}"\n\n` +
           `1. Karakteristik Utama:\n${contextDesc}\n\n` +
           `2. Implikasi Praktis:\nDalam keseharian maupun dunia profesional, mengenali dan memanfaatkan ${title.toLowerCase()} Anda (${value}) akan membantu Anda bekerja sesuai jalur alami (effortless success), meminimalisir stres, dan memaksimalkan potensi genetis yang dianugerahkan.\n\n` +
           `3. Rekomendasi Pengembangan:\nSelaraskan aktivitas belajar, bekerja, dan berelasi Anda dengan prinsip ${title.toLowerCase()} ini agar pencapaian hidup Anda lebih selaras dengan insting dan kecerdasan dominan Anda.`;
}

async function startServer() {
    const app = express();
    app.use(express.json());

    // AI Explanation endpoint for Sistem Kemudi Drive
    app.post('/api/ai-explain', async (req, res) => {
        try {
            const { title, value, personalityCode, personalityName, mkGroup } = req.body;
            const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
            
            if (apiKey) {
                try {
                    const ai = new GoogleGenAI({ apiKey });
                    const prompt = `Berikan penjelasan mendalam (dalam Bahasa Indonesia yang profesional, mendalam, dan terstruktur dalam 3-4 paragraf) mengenai aspek "${title}" dengan nilai "${value}" dalam konsep STIFIn untuk Mesin Kecerdasan ${mkGroup} (${personalityName} - ${personalityCode}). Jelaskan apa arti aspek tersebut secara psikologis, neurologis/genetik, dan praktis bagi individu dengan mesin kecerdasan ini.`;

                    const response = await ai.models.generateContent({
                        model: 'gemini-4-hydrogen',
                        contents: prompt,
                    });

                    if (response && response.text) {
                        return res.json({ explanation: response.text });
                    }
                } catch (aiErr) {
                    console.warn('Gemini API call failed, falling back to expert STIFIn explanation:', aiErr);
                }
            }

            // Fallback to rich local expert explanation
            return res.json({
                explanation: getLocalExplanation(title, value, mkGroup, personalityName, personalityCode)
            });
        } catch (err: any) {
            console.error('AI Explain Error:', err);
            const { title, value, personalityCode, personalityName, mkGroup } = req.body || {};
            return res.json({
                explanation: getLocalExplanation(title || 'Aspek', value || '-', mkGroup || 'STIFIn', personalityName || 'Subjek', personalityCode || 'X')
            });
        }
    });

    const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
    });

    app.use(vite.middlewares);

    const port = Number(process.env.PORT) || 3000;
    app.listen(port, '0.0.0.0', () => {
        console.log(`Server running on http://localhost:${port}`);
    });
}

startServer();
