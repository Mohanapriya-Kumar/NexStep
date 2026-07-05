import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";

interface Task {
  id: string;
  text: string;
  status: "Pending" | "In Progress" | "Completed";
}

const ProductivityHub = () => {
  const [tasks, setTasks] = useState<Task[]>(() => {
    const stored = localStorage.getItem("tasks");
    return stored ? JSON.parse(stored) : [];
  });
  const [taskText, setTaskText] = useState("");
  const [events, setEvents] = useState(() => {
    const stored = localStorage.getItem("calendarEvents");
    return stored ? JSON.parse(stored) : [];
  });

  // 🧠 Persist tasks & events
  useEffect(() => {
    localStorage.setItem("tasks", JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem("calendarEvents", JSON.stringify(events));
  }, [events]);

  // ➕ Add new task
  const addTask = () => {
    if (!taskText.trim()) return;
    const newTask = {
      id: Date.now().toString(),
      text: taskText.trim(),
      status: "Pending" as const,
    };
    setTasks([...tasks, newTask]);
    setTaskText("");
  };

  // ♻️ Move task between columns
  const moveTask = (taskId: string, newStatus: Task["status"]) => {
    setTasks(tasks.map(t => (t.id === taskId ? { ...t, status: newStatus } : t)));
  };

  // ❌ Delete task
  const deleteTask = (taskId: string) => {
    setTasks(tasks.filter(t => t.id !== taskId));
  };

  // 📅 Add event to calendar
  const handleDateClick = (info: any) => {
    const reminder = prompt(`Enter a reminder for ${info.dateStr}`);
    if (reminder) {
      const newEvent = { title: reminder, start: info.dateStr };
      setEvents([...events, newEvent]);
    }
  };

  // 🗑️ Remove event
  const handleEventClick = (info: any) => {
    if (confirm(`Delete reminder: "${info.event.title}"?`)) {
      setEvents(events.filter(e => !(e.title === info.event.title && e.start === info.event.startStr)));
    }
  };

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-3xl font-bold">🎯 Productivity Hub</h1>
      <p className="text-muted-foreground mb-4">
        Manage your tasks, organize your study plan, and stay on track.
      </p>

      {/* 📝 Task Manager */}
      <Card>
        <CardHeader>
          <CardTitle>📝 Task Manager</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 mb-4">
            <input
              type="text"
              placeholder="Enter a task..."
              className="border rounded px-3 py-2 w-full"
              value={taskText}
              onChange={(e) => setTaskText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTask()}
            />
            <Button onClick={addTask}>Add Task</Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {["Pending", "In Progress", "Completed"].map((status) => (
              <Card key={status}>
                <CardHeader>
                  <CardTitle>
                    {status === "Pending" && "🟡 Pending"}
                    {status === "In Progress" && "🟠 In Progress"}
                    {status === "Completed" && "🟢 Completed"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {tasks
                    .filter((t) => t.status === status)
                    .map((t) => (
                      <div
                        key={t.id}
                        className="flex justify-between items-center bg-blue-50 p-2 rounded"
                      >
                        <span>{t.text}</span>
                        <div className="flex gap-2">
                          {status !== "Pending" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => moveTask(t.id, "Pending")}
                            >
                              🔄
                            </Button>
                          )}
                          {status !== "In Progress" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => moveTask(t.id, "In Progress")}
                            >
                              🚧
                            </Button>
                          )}
                          {status !== "Completed" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => moveTask(t.id, "Completed")}
                            >
                              ✅
                            </Button>
                          )}
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => deleteTask(t.id)}
                          >
                            ❌
                          </Button>
                        </div>
                      </div>
                    ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 📅 Calendar */}
      <Card>
        <CardHeader>
          <CardTitle>📅 Calendar</CardTitle>
        </CardHeader>
        <CardContent>
          <FullCalendar
            plugins={[dayGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            selectable={true}
            events={events}
            dateClick={handleDateClick}
            eventClick={handleEventClick}
            height="70vh"
          />
        </CardContent>
      </Card>
    </div>
  );
};

export default ProductivityHub;
