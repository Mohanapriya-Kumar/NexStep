import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import Layout from "./components/Layout";

import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";

// Teacher pages
import CreateCourse from "./pages/teacher/CreateCourse";
import MyCourses from "./pages/teacher/MyCourses";
import ManageCourse from "./pages/teacher/ManageCourse";
import CourseQuizzes from "./pages/teacher/CourseQuizzes";
import CreateQuiz from "./pages/teacher/CreateQuiz";
import CourseAnalytics from "./pages/teacher/CourseAnalytics";
import TeacherAnalytics from "./pages/teacher/TeacherAnalytics";
import CourseStudents from "./pages/teacher/CourseStudents";


// Student pages
import BrowseCourses from "./pages/student/BrowseCourses";
import StudentMyCourses from "./pages/student/MyCourses";
import StudentCourse from "./pages/student/StudentCourse";
import StudentAnalytics from "./pages/student/StudentAnalytics";
import StudentQuiz from "@/pages/student/StudentQuiz";

// Tools
import ProductivityHub from "@/pages/tools/ProductivityHub";

import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

/**
 * Role-based Analytics Route
 * Automatically shows the correct analytics page depending on user role.
 */
const RoleBasedAnalytics = () => {
  const { profile } = useAuth();
  if (profile?.role === "teacher") {
    return <TeacherAnalytics />;
  }
  return <StudentAnalytics />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Auth */}
            <Route path="/auth" element={<Auth />} />

            {/* Dashboard */}
            <Route path="/" element={<Layout><Dashboard /></Layout>} />

            {/* Teacher Routes */}
            <Route path="/create-course" element={<Layout><CreateCourse /></Layout>} />
            <Route path="/courses" element={<Layout><MyCourses /></Layout>} />
            <Route path="/course/:courseId" element={<Layout><ManageCourse /></Layout>} />
            <Route path="/course/:courseId/quizzes" element={<Layout><CourseQuizzes /></Layout>} />
            <Route path="/course/:courseId/quiz/create" element={<Layout><CreateQuiz /></Layout>} />
            <Route path="/course/:courseId/analytics" element={<Layout><CourseAnalytics /></Layout>} />
            <Route path="/course/:courseId/students" element={<Layout><CourseStudents /></Layout>}/>

            {/* Student Routes */}
            <Route path="/browse-courses" element={<Layout><BrowseCourses /></Layout>} />
            <Route path="/my-courses" element={<Layout><StudentMyCourses /></Layout>} />
            <Route path="/course/:courseId/student" element={<Layout><StudentCourse /></Layout>} />
            <Route path="/student/quiz/:quizId" element={<StudentQuiz />} />

            {/* ✅ Role-based Analytics Route */}
            <Route path="/analytics" element={<Layout><RoleBasedAnalytics /></Layout>} />

            {/* Extra routes */}
            <Route path="/students" element={<Layout><StudentAnalytics /></Layout>} />
            <Route path="/performance" element={<Layout><StudentAnalytics /></Layout>} />
            <Route path="/teacher/analytics" element={<Layout><CourseAnalytics /></Layout>} />

            {/* Productivity Hub */}
            <Route
              path="/tools/productivity"
              element={<Layout><ProductivityHub /></Layout>}
            />

            {/* Catch-all */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
