// src/pages/student/StudentQuiz.tsx
import React, { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { supabase } from '@/lib/firebase';
import { Loader2, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

interface Question {
  id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: "A" | "B" | "C" | "D";
  marks: number;
}

export default function StudentQuiz() {
  const { quizId } = useParams<{ quizId: string }>();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const [quiz, setQuiz] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);

  useEffect(() => {
    const loadQuiz = async () => {
      setLoading(true);
      try {
        // Fetch quiz details
        const { data: quizData, error: quizErr } = await supabase
          .from("quizzes")
          .select("*, courses(title)")
          .eq("id", quizId)
          .eq("is_published", true)
          .single();

        if (quizErr || !quizData) {
          toast({ title: "Quiz not found", variant: "destructive" });
          navigate("/student/my-courses");
          return;
        }

        setQuiz(quizData);

        // Fetch related questions
        const { data: qs, error: qErr } = await supabase
          .from("quiz_questions")
          .select("*")
          .eq("quiz_id", quizData.id)
          .order("id");

        if (qErr) throw qErr;
        setQuestions(qs || []);
      } catch (err) {
        console.error(err);
        toast({ title: "Failed to load quiz", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };

    loadQuiz();
  }, [quizId, navigate, toast]);

  // Correct setAnswers usage
  const handleSelect = (qid: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [qid]: value }));
  };

  const handleSubmit = async () => {
    // Compute score locally first
    let total = 0;
    let max = 0;

    questions.forEach((q) => {
      max += q.marks;
      if (answers[q.id] === q.correct_answer) total += q.marks;
    });

    // calculate percentage (guard divide by zero)
    const percentage = max > 0 ? Math.round((total / max) * 100) : 0;

    setScore(total);
    setSubmitted(true);

    // Save attempt to supabase so analytics can pick it up
    try {
      // require profile
      if (!profile) {
        toast({ title: "Not signed in", description: "Please sign in to submit the quiz", variant: "destructive" });
        return;
      }

      const { error } = await supabase.from("quiz_attempts").insert([
        {
          student_id: profile.id,
          quiz_id: quizId,
          course_id: quiz.course_id,
          quiz_title: quiz.title,
          course_title: quiz.courses?.title || "Course",
          score: total,
          total_marks: max,
          percentage: percentage,
          completed_at: new Date().toISOString(),
        },
      ]);

      if (error) {
        console.error("Error recording quiz attempt:", error);
        toast({ title: "Failed to save attempt", variant: "destructive" });
      } else {
        toast({ title: "Quiz submitted!", description: `You scored ${total}/${max} (${percentage}%)` });
      }
    } catch (err) {
      console.error("Error inserting quiz_attempts:", err);
      toast({ title: "Failed to save attempt", variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[70vh] text-gray-500">
        <Loader2 className="animate-spin mr-2" /> Loading quiz...
      </div>
    );
  }

  if (!quiz) return null;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4 mb-4">
        <Link to={`/course/${quiz.course_id}/student`}>
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-2xl font-bold">{quiz.title}</h1>
      </div>

      {submitted ? (
        <Card>
          <CardHeader>
            <CardTitle>Quiz Completed!</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-lg">Your Score: <strong>{score}</strong> / {questions.reduce((a, b) => a + b.marks, 0)}</p>
            <Button onClick={() => navigate(`/course/${quiz.course_id}/student`)}>
              Back to Course
            </Button>
          </CardContent>
        </Card>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
        >
          <Card>
            <CardHeader>
              <CardTitle>{quiz.title}</CardTitle>
              <p className="text-sm text-gray-500">{quiz.description}</p>
            </CardHeader>
            <CardContent className="space-y-6">
              {questions.map((q, index) => (
                <div key={q.id} className="border p-4 rounded-lg space-y-2">
                  <p className="font-medium">
                    {index + 1}. {q.question_text}
                  </p>
                  <RadioGroup
                    onValueChange={(v) => handleSelect(q.id, v)}
                    value={answers[q.id] || ""}
                  >
                    {(["A", "B", "C", "D"] as const).map((opt) => (
                      <div key={opt} className="flex items-center space-x-2">
                        <RadioGroupItem value={opt} id={`${q.id}-${opt}`} />
                        <Label htmlFor={`${q.id}-${opt}`}>
                          {opt === "A" && q.option_a}
                          {opt === "B" && q.option_b}
                          {opt === "C" && q.option_c}
                          {opt === "D" && q.option_d}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
              ))}

              <Button type="submit" className="w-full">
                Submit Quiz
              </Button>
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}
