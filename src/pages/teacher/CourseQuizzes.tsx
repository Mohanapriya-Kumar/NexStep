// src/pages/teacher/CourseQuizzes.tsx
import React, { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from '@/lib/firebase';
import { GoogleGenAI } from '@google/genai';

interface Question {
  id?: string; // present when loaded from DB
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: "A" | "B" | "C" | "D";
  marks: number;
}

const defaultQuestion = (): Question => ({
  question_text: "",
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  correct_answer: "A",
  marks: 1,
});

/** Fallback parser (keeps same as before) */
function fallbackParsePlainQuiz(text: string): Question[] {
  if (!text) return [defaultQuestion()];
  const cleaned = text
    .replace(/\*\*/g, "")
    .replace(/---/g, "\n")
    .replace(/\r/g, "\n");
  const blocks = cleaned.split(/\n(?=\d+\.)/g);
  const out: Question[] = [];

  for (const block of blocks) {
    const lines = block.split(/\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const q: Question = defaultQuestion();
    const firstLine = lines[0].replace(/^\d+\.\s*/, "");
    if (/here is .*question/i.test(firstLine) || /based on .*content/i.test(firstLine)) continue;
    q.question_text = firstLine.replace(/Correct Answer[:\-\s]*[A-Da-d]?\)?/gi, "").trim();
    let foundAnswer: string | null = null;
    for (const line of lines.slice(1)) {
      const optMatch = line.match(/^([A-D])[)\.\:]?\s*(.*)$/i);
      if (optMatch) {
        const letter = optMatch[1].toUpperCase();
        let val = optMatch[2].trim();
        val = val.replace(/\b[oO]?rrect Answer[:\-\s]*[A-Da-d]?\)?\.?\s*/g, "").trim();
        if (letter === "A") q.option_a = val;
        if (letter === "B") q.option_b = val;
        if (letter === "C") q.option_c = val;
        if (letter === "D") q.option_d = val;
      }
      const ansMatch = line.match(/Correct Answer[:\s]*([A-D])/i);
      if (ansMatch) foundAnswer = ansMatch[1].toUpperCase();
    }
    if (foundAnswer) q.correct_answer = foundAnswer as any;
    out.push(q);
  }

  return out.length ? out : [defaultQuestion()];
}

export default function CourseQuizzes() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  // generator/editor state
  const [courseMaterials, setCourseMaterials] = useState<any[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState("");
  const [geminiFile, setGeminiFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [showEditor, setShowEditor] = useState(false);

  const getBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = reader.result?.toString().split(',')[1] || "";
        resolve(base64String);
      };
      reader.onerror = error => reject(error);
    });
  };

  const [quizTitle, setQuizTitle] = useState("");
  const [quizDescription, setQuizDescription] = useState("");
  const [timeLimit, setTimeLimit] = useState(30);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [saving, setSaving] = useState(false);

  // existing quizzes list
  const [existingQuizzes, setExistingQuizzes] = useState<any[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);

  // editing existing quiz id
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);

  // fetch quizzes for teacher view (draft + published)
  const fetchQuizzes = async () => {
    if (!courseId) return;
    setLoadingQuizzes(true);
    try {
      const { data, error } = await supabase
        .from("quizzes")
        .select("id, title, description, is_published, total_marks, time_limit, created_at")
        .eq("course_id", courseId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setExistingQuizzes(data || []);
    } catch (err) {
      console.error("Error fetching quizzes:", err);
      toast({ title: "Failed to load quizzes", variant: "destructive" });
    } finally {
      setLoadingQuizzes(false);
    }
  };

  useEffect(() => {
    fetchQuizzes();
  }, [courseId]);

  useEffect(() => {
    const fetchMaterials = async () => {
      if (!courseId) return;
      try {
        const { data, error } = await supabase
          .from("course_materials")
          .select("id, title")
          .eq("course_id", courseId);
        if (!error && data) {
          setCourseMaterials(data);
        }
      } catch (err) {
        console.error("Error fetching course materials:", err);
      }
    };
    fetchMaterials();
  }, [courseId]);

  const updateQuestion = (i: number, field: keyof Question, value: string | number) => {
    const updated = [...questions];
    // @ts-ignore
    updated[i][field] = value;
    setQuestions(updated);
  };

  const addQuestion = () => setQuestions([...questions, defaultQuestion()]);
  const removeQuestion = (i: number) => {
    if (questions.length > 1) setQuestions(questions.filter((_, idx) => idx !== i));
  };

  // load quiz into editor for editing
  const handleEdit = async (quizId: string) => {
    if (!quizId) return;
    setLoading(true);
    try {
      // fetch quiz row
      const { data: quizRow, error: quizErr } = await supabase
        .from("quizzes")
        .select("*")
        .eq("id", quizId)
        .single();
      if (quizErr || !quizRow) throw quizErr || new Error("Quiz not found");

      // fetch questions
      const { data: qRows, error: qErr } = await supabase
        .from("quiz_questions")
        .select("*")
        .eq("quiz_id", quizId)
        .order("id", { ascending: true });
      if (qErr) throw qErr;

      // map DB to editor format
      const mapped: Question[] = (qRows || []).map((r: any) => ({
        id: r.id,
        question_text: r.question_text || "",
        option_a: r.option_a || "",
        option_b: r.option_b || "",
        option_c: r.option_c || "",
        option_d: r.option_d || "",
        correct_answer: (r.correct_answer || "A") as any,
        marks: Number(r.marks || 1),
      }));

      setEditingQuizId(quizId);
      setQuizTitle(quizRow.title || "");
      setQuizDescription(quizRow.description || "");
      setTimeLimit(quizRow.time_limit || 30);
      setQuestions(mapped.length ? mapped : [defaultQuestion()]);
      setShowEditor(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Failed to load quiz for edit:", err);
      toast({ title: "Failed to load quiz", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // unpublish quiz (set is_published = false)
  const handleUnpublish = async (quizId: string) => {
    if (!confirm("Are you sure you want to unpublish this quiz? Students will not be able to access it.")) return;
    try {
      const { error } = await supabase.from("quizzes").update({ is_published: false }).eq("id", quizId);
      if (error) throw error;
      toast({ title: "Quiz unpublished" });
      await fetchQuizzes();
    } catch (err) {
      console.error("Unpublish failed:", err);
      toast({ title: "Failed to unpublish", variant: "destructive" });
    }
  };

  // delete quiz and its questions
  const handleDelete = async (quizId: string) => {
    if (!confirm("Delete this quiz and all its questions? This cannot be undone.")) return;
    setLoadingQuizzes(true);
    try {
      // delete questions first (if your DB has FK with cascade, this is optional)
      const { error: qErr } = await supabase.from("quiz_questions").delete().eq("quiz_id", quizId);
      if (qErr) throw qErr;
      const { error: qzErr } = await supabase.from("quizzes").delete().eq("id", quizId);
      if (qzErr) throw qzErr;
      toast({ title: "Quiz deleted" });
      // If currently editing this quiz, close editor
      if (editingQuizId === quizId) {
        setEditingQuizId(null);
        setShowEditor(false);
        setQuestions([]);
      }
      await fetchQuizzes();
    } catch (err) {
      console.error("Delete failed:", err);
      toast({ title: "Failed to delete quiz", variant: "destructive" });
    } finally {
      setLoadingQuizzes(false);
    }
  };

  // Generate quiz from selected materials and prompt
  const handleGenerate = async () => {
    if (selectedMaterials.length === 0 && !customPrompt.trim() && !geminiFile) {
      toast({ title: "Select a topic, enter a prompt, or choose a file", variant: "destructive" });
      return;
    }

    setLoading(true);

    try {
      // Get API key from env or localStorage
      let apiKey = import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem("GEMINI_API_KEY") || "";
      if (!apiKey) {
        const userKey = prompt("Please enter your Gemini API Key:");
        if (!userKey) {
          toast({ title: "Gemini API Key is required to generate quiz", variant: "destructive" });
          setLoading(false);
          return;
        }
        localStorage.setItem("GEMINI_API_KEY", userKey);
        apiKey = userKey;
      }

      const ai = new GoogleGenAI({ apiKey });

      const selectedTitles = courseMaterials
        .filter(m => selectedMaterials.includes(m.id))
        .map(m => m.title);

      const topicContext = selectedTitles.join(", ");
      const promptText = customPrompt.trim();

      let promptInstruction = `Generate a quiz with multiple-choice questions (MCQs) in JSON format.
Topics to include: ${topicContext || "General Course Material"}.
Custom prompt/guidelines: ${promptText || "None"}.

You MUST return a JSON array containing questions. Each question must follow this exact typescript interface:
interface Question {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: "A" | "B" | "C" | "D";
  marks: number;
}

Do NOT include any markdown code blocks (like \`\`\`json) or extra text. Return ONLY the raw JSON array.`;

      let contents: any[] = [promptInstruction];

      if (geminiFile) {
        const base64Data = await getBase64(geminiFile);
        contents.push({
          inlineData: {
            data: base64Data,
            mimeType: geminiFile.type || "application/pdf"
          }
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: contents,
        config: {
          responseMimeType: 'application/json'
        }
      });

      const responseText = response.text || "";
      let cleanJsonText = responseText.trim();
      if (cleanJsonText.startsWith("```")) {
        cleanJsonText = cleanJsonText.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      }

      const parsed = JSON.parse(cleanJsonText);

      if (!Array.isArray(parsed)) {
        throw new Error("Gemini response is not a JSON array");
      }

      const mappedQuestions = parsed.map((q: any) => ({
        question_text: q.question_text || "Untitled Question",
        option_a: q.option_a || q.options?.A || "",
        option_b: q.option_b || q.options?.B || "",
        option_c: q.option_c || q.options?.C || "",
        option_d: q.option_d || q.options?.D || "",
        correct_answer: (q.correct_answer || "A").toUpperCase() as "A" | "B" | "C" | "D",
        marks: Number(q.marks || 5)
      }));

      setQuestions(mappedQuestions);
      setQuizTitle(`AI Generated Quiz`);
      setQuizDescription(`AI generated assessment based on: ${topicContext || 'Prompt'}`);
      setEditingQuizId(null);
      setShowEditor(true);
      toast({ title: "Quiz generated successfully!", description: `Loaded ${mappedQuestions.length} questions.` });
    } catch (err: any) {
      console.error("Gemini generation error:", err);
      toast({ title: "Generation failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // Save or update quiz
  const handleSave = async (publish = false) => {
    if (!courseId) {
      toast({ title: "Missing course ID", variant: "destructive" });
      return;
    }
    if (!quizTitle.trim()) {
      toast({ title: "Quiz title required", variant: "destructive" });
      return;
    }
    if (questions.some((q) => !q.question_text.trim())) {
      toast({ title: "Each question requires text", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const totalMarks = questions.reduce((s, q) => s + (q.marks || 0), 0);

      let quizId = editingQuizId;

      if (quizId) {
        // update existing quiz
        const { error: updateErr } = await supabase
          .from("quizzes")
          .update({
            title: quizTitle,
            description: quizDescription,
            total_marks: totalMarks,
            time_limit: timeLimit,
            is_published: publish,
          })
          .eq("id", quizId);
        if (updateErr) throw updateErr;

        // remove existing questions for this quiz, then re-insert
        const { error: delErr } = await supabase.from("quiz_questions").delete().eq("quiz_id", quizId);
        if (delErr) throw delErr;
      } else {
        // insert new quiz
        const { data: qInsert, error: quizErr } = await supabase
          .from("quizzes")
          .insert({
            course_id: courseId,
            title: quizTitle,
            description: quizDescription,
            total_marks: totalMarks,
            time_limit: timeLimit,
            is_published: publish,
          })
          .select()
          .single();
        if (quizErr) throw quizErr;
        quizId = qInsert.id;
      }

      // insert questions
      const qRows = questions.map((q) => ({
        quiz_id: quizId,
        question_text: q.question_text,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_answer: q.correct_answer,
        marks: q.marks,
      }));
      const { error: qErr } = await supabase.from("quiz_questions").insert(qRows);
      if (qErr) throw qErr;

      toast({ title: publish ? "Quiz published!" : "Quiz saved as draft" });
      await fetchQuizzes();
      // reset editor
      setEditingQuizId(null);
      setShowEditor(false);
      setSelectedMaterials([]);
      setCustomPrompt("");
      setQuestions([]);
      setQuizTitle("");
      setQuizDescription("");
    } catch (err) {
      console.error("Save error:", err);
      toast({ title: "Failed to save quiz", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4 mb-2">
        <Link to={`/course/${courseId}`}>
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-2xl font-bold">Advanced Quiz Builder</h1>
      </div>

      {/* Generator */}
      {!showEditor ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Manual Creator Option Card */}
          <Card className="hover:border-indigo-500/50 transition duration-300 flex flex-col justify-between">
            <CardHeader>
              <CardTitle>Manual Creator</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Build a quiz question-by-question manually in an editable workspace.
              </p>
            </CardHeader>
            <CardContent className="pt-2 mt-auto">
              <Button 
                onClick={() => {
                  setEditingQuizId(null);
                  setQuizTitle("");
                  setQuizDescription("");
                  setTimeLimit(30);
                  setQuestions([defaultQuestion()]);
                  setShowEditor(true);
                }}
                className="w-full bg-indigo-600 hover:bg-indigo-700"
              >
                Create Quiz Manually
              </Button>
            </CardContent>
          </Card>

          {/* AI Generator Option Card */}
          <Card className="hover:border-indigo-500/50 transition duration-300">
            <CardHeader>
              <CardTitle>AI Generator</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Generate structured quiz questions instantly from your course modules and a custom prompt.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Checkboxes of topics */}
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Select Topics to Include</Label>
                {courseMaterials.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No topics uploaded. Go to Manage Course to add modules.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 border p-3 rounded-lg max-h-40 overflow-y-auto bg-slate-50">
                    {courseMaterials.map((mat) => (
                      <div key={mat.id} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id={`mat-${mat.id}`}
                          checked={selectedMaterials.includes(mat.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedMaterials([...selectedMaterials, mat.id]);
                            } else {
                              setSelectedMaterials(selectedMaterials.filter(id => id !== mat.id));
                            }
                          }}
                          className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <Label htmlFor={`mat-${mat.id}`} className="text-xs font-medium cursor-pointer truncate">
                          {mat.title}
                        </Label>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Prompt */}
              <div className="space-y-2">
                <Label htmlFor="customPrompt" className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Custom Prompt / Focus</Label>
                <Textarea
                  id="customPrompt"
                  placeholder="e.g. Focus on cryptography basics, make it challenging..."
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  rows={2}
                  className="text-xs"
                />
              </div>

              {/* Local File Selector Directly to Gemini */}
              <div className="space-y-2">
                <Label htmlFor="geminiFile" className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                  Upload Source Materials (PDF/Doc) Directly to Gemini
                </Label>
                <Input
                  id="geminiFile"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={(e) => setGeminiFile(e.target.files?.[0] || null)}
                  className="text-xs cursor-pointer bg-white"
                />
                {geminiFile && (
                  <p className="text-[10px] text-muted-foreground italic">
                    Selected: {geminiFile.name} ({(geminiFile.size / 1024 / 1024).toFixed(2)} MB)
                  </p>
                )}
              </div>

              <Button 
                onClick={handleGenerate} 
                disabled={loading}
                className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700"
              >
                {loading ? "Generating..." : "Generate AI Quiz Questions"}
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        // Editor
        <form onSubmit={(e) => { e.preventDefault(); handleSave(false); }}>
          <Card>
            <CardHeader>
              <CardTitle>{editingQuizId ? "Edit Quiz" : "Edit & Save Quiz"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Title</Label>
                <Input value={quizTitle} onChange={(e) => setQuizTitle(e.target.value)} />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={quizDescription} onChange={(e) => setQuizDescription(e.target.value)} />
              </div>
              <div>
                <Label>Time limit (minutes)</Label>
                <Input type="number" min={1} value={timeLimit} onChange={(e) => setTimeLimit(Number(e.target.value || 1))} />
              </div>

              <div className="space-y-4">
                {questions.map((q, i) => (
                  <Card key={i}>
                    <CardHeader className="flex justify-between items-center">
                      <div className="font-medium">Question {i + 1}</div>
                      <div>
                        {questions.length > 1 && (
                          <Button variant="outline" size="icon" onClick={() => removeQuestion(i)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div>
                        <Label>Question Text</Label>
                        <Textarea value={q.question_text} onChange={(e) => updateQuestion(i, "question_text", e.target.value)} />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div><Label>Option A</Label><Input value={q.option_a} onChange={(e) => updateQuestion(i, "option_a", e.target.value)} /></div>
                        <div><Label>Option B</Label><Input value={q.option_b} onChange={(e) => updateQuestion(i, "option_b", e.target.value)} /></div>
                        <div><Label>Option C</Label><Input value={q.option_c} onChange={(e) => updateQuestion(i, "option_c", e.target.value)} /></div>
                        <div><Label>Option D</Label><Input value={q.option_d} onChange={(e) => updateQuestion(i, "option_d", e.target.value)} /></div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label>Correct Answer</Label>
                          <select className="w-full p-2 border rounded" value={q.correct_answer} onChange={(e) => updateQuestion(i, "correct_answer", e.target.value)}>
                            <option value="A">A</option>
                            <option value="B">B</option>
                            <option value="C">C</option>
                            <option value="D">D</option>
                          </select>
                        </div>
                        <div>
                          <Label>Marks</Label>
                          <Input type="number" min={1} value={q.marks} onChange={(e) => updateQuestion(i, "marks", Number(e.target.value || 1))} />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={addQuestion}>
                  <Plus className="h-4 w-4 mr-2" /> Add Question
                </Button>
                <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save as Draft"}</Button>
                <Button type="button" onClick={() => handleSave(true)} disabled={saving}>{saving ? "Saving..." : "Save & Publish"}</Button>
                <Button type="button" variant="outline" onClick={() => { setShowEditor(false); setEditingQuizId(null); }}>{`Cancel`}</Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* Existing Quizzes Section */}
      <div className="mt-10">
        <h2 className="text-xl font-semibold mb-4">Your Quizzes</h2>
        {loadingQuizzes ? (
          <p className="text-muted-foreground">Loading quizzes...</p>
        ) : existingQuizzes.length === 0 ? (
          <p className="text-muted-foreground">No quizzes found for this course.</p>
        ) : (
          <div className="space-y-3">
            {existingQuizzes.map((quiz) => (
              <Card key={quiz.id} className="border hover:shadow-sm transition">
                <CardContent className="flex justify-between items-center p-4">
                  <div>
                    <h3 className="font-medium">{quiz.title}</h3>
                    <p className="text-sm text-muted-foreground">{quiz.description}</p>
                    <div className="text-xs text-gray-500 mt-1">
                      {quiz.total_marks} marks • {quiz.time_limit || "No"} min •{" "}
                      {quiz.is_published ? (
                        <span className="text-green-600 font-medium">Published</span>
                      ) : (
                        <span className="text-gray-500">Draft</span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleEdit(quiz.id)}>Edit</Button>

                    {quiz.is_published ? (
                      <Button size="sm" asChild>
                        <a href={`/student/quiz/${quiz.id}`} target="_blank" rel="noreferrer">Preview</a>
                      </Button>
                    ) : null}

                    {quiz.is_published ? (
                      <Button size="sm" variant="outline" onClick={() => handleUnpublish(quiz.id)}>Unpublish</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => handleSave(true)}>Publish</Button>
                      // Note: this publishes the currently edited/new quiz; for publishing a draft directly you'd call an endpoint to set is_published true
                    )}

                    <Button size="sm" variant="destructive" onClick={() => handleDelete(quiz.id)}>
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
