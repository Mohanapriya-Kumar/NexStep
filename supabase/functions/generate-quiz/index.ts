// // Supabase Edge Function: generate-quiz
// // Generates a quiz using Gemini based on provided notes

// Deno.serve(async (req) => {
//   const headers = new Headers({
//     "Access-Control-Allow-Origin": "*",
//     "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
//     "Content-Type": "application/json",
//   });

//   // Handle preflight requests (CORS)
//   if (req.method === "OPTIONS") {
//     return new Response("ok", { headers });
//   }

//   try {
//     const { notes } = await req.json();

//     if (!notes || notes.trim() === "") {
//       return new Response(JSON.stringify({ error: "Notes text is required" }), {
//         status: 400,
//         headers,
//       });
//     }

//     // Gemini API key (from environment variable)
//     const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
//     if (!GEMINI_API_KEY) {
//       throw new Error("Missing Gemini API key in environment variables");
//     }

//     const geminiResponse = await fetch(
//       "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=" + GEMINI_API_KEY,
//       {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           contents: [
//             {
//               parts: [
//                 {
//                   text: `Generate a 10-question multiple-choice quiz (with 4 options and correct answers) based on the following notes:\n\n${notes}`,
//                 },
//               ],
//             },
//           ],
//         }),
//       }
//     );

//     const result = await geminiResponse.json();

//     if (!geminiResponse.ok) {
//       throw new Error(JSON.stringify(result));
//     }

//     const quizText =
//       result?.candidates?.[0]?.content?.parts?.[0]?.text ||
//       "No quiz content generated.";

//     return new Response(
//       JSON.stringify({ success: true, quiz: quizText }),
//       { headers }
//     );
//   } catch (err) {
//     console.error("❌ Function Error:", err);
//     return new Response(
//       JSON.stringify({
//         success: false,
//         error: err.message || "Internal server error",
//       }),
//       { status: 500, headers }
//     );
//   }
// });
// Supabase Edge Function: generate-quiz
// Generates a quiz using Gemini based on provided notes or PDF upload

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

// New, safer function to convert ArrayBuffer to Base64 (avoids stack overflow)
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const len = bytes.byteLength;
  // Process in chunks to prevent 'Maximum call stack size exceeded'
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

Deno.serve(async (req) => {
  const headers = new Headers({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Content-Type": "application/json",
  });

  // Handle preflight requests (CORS)
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  let quizText = "No quiz content generated.";

  try {
    const formData = await req.formData();
    const notes = formData.get("notes")?.toString() || "";
    // Note: The file part from the client is a File object in Deno context
    const pdfFile = formData.get("pdf") as File | null; 

    if (!notes && !pdfFile) {
      return new Response(JSON.stringify({ error: "Notes text or PDF file is required" }), {
        status: 400,
        headers,
      });
    }

    // --- 1. Get API Key (from environment variable) ---
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    
    if (!GEMINI_API_KEY) {
      throw new Error("Missing Gemini API key in environment variables");
    }
    
    let filePart = null;
    let textPrompt = notes;
    
    // --- 2. Handle PDF Content Conversion ---
    if (pdfFile && pdfFile.size > 0) {
      const fileBytes = await pdfFile.arrayBuffer();
      const base64Content = arrayBufferToBase64(fileBytes);

      // Construct the file part for the Gemini API call
      filePart = {
        inlineData: {
          data: base64Content,
          mimeType: pdfFile.type,
        }
      };
      // Append a note to the prompt text so Gemini knows what the file is
      textPrompt += `\n\n(File: ${pdfFile.name} - Generate the quiz based on this content.)`;
    }

    // --- 3. Prepare Content Array ---
    // Start with the file part (if it exists), then add the text prompt.
    const partsArray = [];
    if (filePart) {
        partsArray.push(filePart);
    }
    partsArray.push({
        text: `Generate a 10-question multiple-choice quiz (with 4 options and correct answers) based on the following content:\n\n${textPrompt}`,
    });

    const contentsArray = [{ parts: partsArray }];


    // --- 4. Call Gemini API ---
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + GEMINI_API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: contentsArray, // Use the new contentsArray
        }),
      }
    );

    const result = await geminiResponse.json();

    if (!geminiResponse.ok) {
        throw new Error(JSON.stringify(result));
    }

    quizText =
      result?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No quiz content generated.";

    return new Response(
      JSON.stringify({ success: true, quiz: quizText }),
      { headers }
    );
  } catch (err) {
    console.error("❌ Function Error:", err);
    return new Response(
      JSON.stringify({
        success: false,
        error: err.message || "Internal server error",
      }),
      { status: 500, headers }
    );
  }
});