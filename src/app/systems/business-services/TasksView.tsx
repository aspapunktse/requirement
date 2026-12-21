"use client";

import type { RegisterTask } from "@/lib/business-service-register";

/**
 * The "My tasks" tab (design proposal A, #652): what waits on the acting User, derived from the same state on every read: exercises to
 * sign off or fix and resubmit, plan drafts to approve, and, for the owner, services never tested, overdue or needing a re-test.
 */
export function TasksView({ tasks, onOpen }: { tasks: RegisterTask[]; onOpen: (task: RegisterTask) => void }) {
  return (
    <section className="hc-card" aria-labelledby="bc-tasks-h">
      <div className="hc-card-h">
        <h2 id="bc-tasks-h">My tasks</h2>
        <p>{tasks.length === 0 ? "Nothing waiting" : `${tasks.length} waiting`}</p>
      </div>
      <div className="hc-card-b">
        {tasks.length === 0 ? (
          <p className="hc-empty">Nothing waiting on you.</p>
        ) : (
          <ul className="bc-tasks">
            {tasks.map((task) => (
              <li key={task.id} className="bc-task">
                <div>
                  <div className="t">{task.title}</div>
                  <div className="s">{task.detail}</div>
                </div>
                <button type="button" className="hc-btn primary" onClick={() => onOpen(task)}>
                  Open
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
