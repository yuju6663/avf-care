export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json;charset=UTF-8"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    if (url.pathname === "/api/log" && request.method === "POST") {
      const b = await request.json();
      await env.DB.prepare(
        "INSERT INTO care_logs (patient_id, vascular_type, stage, log_type, result_value, quiz_score, duration_sec) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        b.patient_id || "AVF-2026-001", b.vascular_type || "AVF", b.stage || 1,
        b.log_type, b.result_value || "", b.quiz_score || "", b.duration_sec || 0
      ).run();
      return new Response(JSON.stringify({ ok: true }), { headers: cors });
    }

    if (url.pathname === "/api/summary" && request.method === "GET") {
      const { results } = await env.DB.prepare(`
        SELECT patient_id, COUNT(*) AS total_views,
          SUM(CASE WHEN log_type = 'wound_ai' THEN 1 ELSE 0 END) AS upload_count,
          SUM(CASE WHEN log_type = 'exercise' THEN 1 ELSE 0 END) AS exercise_count,
          SUM(duration_sec) AS total_seconds, MAX(quiz_score) AS latest_quiz
        FROM care_logs GROUP BY patient_id
      `).all();
      return new Response(JSON.stringify({ ok: true, data: results }), { headers: cors });
    }

    if (url.pathname === "/api/analyze-wound" && request.method === "POST") {
      const { imageBase64 } = await request.json();
      const bytes = Uint8Array.from(atob(imageBase64.split(",").pop()), c => c.charCodeAt(0));
      const aiRes = await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", {
        image: [...bytes],
        prompt: "你是洗腎室衛教護理師，請用繁體中文簡短評估此動靜脈廔管傷口或針孔照片有無滲血、血腫或紅腫感染跡象，並給予居家照護與何時需立即就醫的提醒。"
      });
      return new Response(JSON.stringify({ ok: true, advice: aiRes.response }), { headers: cors });
    }

    return env.ASSETS.fetch(request);
  }
};
