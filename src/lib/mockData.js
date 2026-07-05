// src/lib/mockData.js

export const MOCK_PROFILES = [
  {
    id: "demo-student-id",
    full_name: "Demo Student",
    role: "student",
    avatar_url: ""
  },
  {
    id: "demo-teacher-id",
    full_name: "Mohanapriya K.",
    role: "teacher",
    avatar_url: ""
  }
];

export const MOCK_COURSES = [
  {
    id: "course-1",
    title: "Introduction to Computer Science",
    course_code: "CS101",
    description: "Learn foundational concepts of computer science including variables, algorithms, loops, and object-oriented programming using modern languages.",
    teacher_id: "demo-teacher-id",
    created_at: new Date(Date.now() - 3600000 * 24 * 10).toISOString(),
    profiles: {
      full_name: "Mohanapriya K."
    },
    _count: {
      enrollments: 45
    }
  },
  {
    id: "course-2",
    title: "Artificial Intelligence & Ethics",
    course_code: "AI202",
    description: "An overview of artificial intelligence systems, neural networks, machine learning algorithms, and critical ethical implications of deploying AI at scale.",
    teacher_id: "demo-teacher-id",
    created_at: new Date(Date.now() - 3600000 * 24 * 7).toISOString(),
    profiles: {
      full_name: "Mohanapriya K."
    },
    _count: {
      enrollments: 28
    }
  },
  {
    id: "course-3",
    title: "UX/UI Design Foundations",
    course_code: "UX105",
    description: "Understand layout systems, color theory, wireframing, interactive prototyping, and how to conduct meaningful user testing for web and mobile interfaces.",
    teacher_id: "demo-teacher-id",
    created_at: new Date(Date.now() - 3600000 * 24 * 5).toISOString(),
    profiles: {
      full_name: "Mohanapriya K."
    },
    _count: {
      enrollments: 36
    }
  }
];

export const MOCK_COURSE_MATERIALS = [
  {
    id: "material-1",
    course_id: "course-1",
    title: "Lecture 1: Algorithmic Thinking",
    description: "An introduction to step-by-step problem solving, flowchart design, and pseudocode structure.",
    file_url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
    file_type: "application/pdf",
    file_size: 1024 * 350,
    created_at: new Date(Date.now() - 3600000 * 24 * 9).toISOString()
  },
  {
    id: "material-2",
    course_id: "course-1",
    title: "Lecture 2: Introduction to Python syntax",
    description: "Syntax rules, naming variables, defining functions, and utilizing conditional blocks.",
    file_url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
    file_type: "application/pdf",
    file_size: 1024 * 420,
    created_at: new Date(Date.now() - 3600000 * 24 * 8).toISOString()
  },
  {
    id: "material-3",
    course_id: "course-2",
    title: "Reading: Introduction to Neural Networks",
    description: "Understanding feedforward networks, neurons, weights, bias, and training via backpropagation.",
    file_url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
    file_type: "application/pdf",
    file_size: 1024 * 850,
    created_at: new Date(Date.now() - 3600000 * 24 * 6).toISOString()
  },
  {
    id: "material-4",
    course_id: "course-3",
    title: "Design Guidelines: Figma Best Practices",
    description: "Guidelines for maintaining design tokens, grids, layout grids, components, and auto-layout frames.",
    file_url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
    file_type: "application/pdf",
    file_size: 1024 * 1250,
    created_at: new Date(Date.now() - 3600000 * 24 * 4).toISOString()
  }
];

export const MOCK_QUIZZES = [
  {
    id: "quiz-1",
    course_id: "course-2",
    title: "AI Ethics Foundations Quiz",
    description: "Test your understanding of algorithmic fairness, neural network logic, and automated bias systems.",
    time_limit: 15,
    total_marks: 20,
    is_published: true,
    created_at: new Date(Date.now() - 3600000 * 24 * 5).toISOString()
  },
  {
    id: "quiz-2",
    course_id: "course-3",
    title: "UX Design Fundamentals",
    description: "Covering layout constraints, heuristics, and user testing methodology.",
    time_limit: 10,
    total_marks: 10,
    is_published: true,
    created_at: new Date(Date.now() - 3600000 * 24 * 3).toISOString()
  }
];

export const MOCK_QUIZ_QUESTIONS = [
  // AI Quiz Questions
  {
    id: "q-1",
    quiz_id: "quiz-1",
    question_text: "Which of the following describes 'Algorithmic Bias'?",
    option_a: "Systemic errors in a computer system that create unfair outcomes.",
    option_b: "The speed limit of neural network computation cycles.",
    option_c: "The preferences of software developers when choosing IDE themes.",
    option_d: "A visual distortion in neural network image classification.",
    correct_answer: "A",
    marks: 10
  },
  {
    id: "q-2",
    quiz_id: "quiz-1",
    question_text: "What is the primary role of a 'Loss Function' in training neural networks?",
    option_a: "To delete unused nodes to free up server hardware memory.",
    option_b: "To measure how poorly the model is performing relative to correct tags.",
    option_c: "To secure user login databases with hash encryption codes.",
    option_d: "To export weights into CSV spreadsheets.",
    correct_answer: "B",
    marks: 10
  },
  // UX Quiz Questions
  {
    id: "q-3",
    quiz_id: "quiz-2",
    question_text: "What is the primary objective of a 'Wireframe'?",
    option_a: "To present final branding colors and high-res imagery.",
    option_b: "To outline structural content layout and visual hierarchy.",
    option_c: "To code the responsive React container layouts.",
    option_d: "To test load times under 3G networks.",
    correct_answer: "B",
    marks: 5
  },
  {
    id: "q-4",
    quiz_id: "quiz-2",
    question_text: "Which heuristic refers to keeping users informed of the app's current task?",
    option_a: "Error prevention guidelines.",
    option_b: "Flexibility and efficiency of use.",
    option_c: "Visibility of system status.",
    option_d: "Match between system and the real world.",
    correct_answer: "C",
    marks: 5
  }
];

export const MOCK_COURSE_ENROLLMENTS = [
  {
    id: "enroll-1",
    course_id: "course-1",
    student_id: "demo-student-id",
    enrolled_at: new Date(Date.now() - 3600000 * 24 * 8).toISOString()
  },
  {
    id: "enroll-2",
    course_id: "course-2",
    student_id: "demo-student-id",
    enrolled_at: new Date(Date.now() - 3600000 * 24 * 6).toISOString()
  }
];

export const MOCK_QUIZ_ATTEMPTS = [
  {
    id: "attempt-1",
    quiz_id: "quiz-1",
    student_id: "demo-student-id",
    score: 20,
    total_marks: 20,
    percentage: 100,
    completed_at: new Date(Date.now() - 3600000 * 24 * 2).toISOString()
  }
];
