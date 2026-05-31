import TaskCard from './TaskCard';

export default function TaskColumn({ title, tasks, type }: {
  title: string;
  tasks: { id: string, title: string, progress: number, medals: number[] }[];
  type: "analytical" | "spreadsheet" | "code";
}) {
  return (
    <div className={`type-${type} common-container rounded-[15px] bg-[var(--type-color)]`}>
      <div className="flex items-center justify-center bg-[var(--type-color-dark)] text-[11px] h-[25px] font-semibold rounded-t-[15px]">{title}</div>
      <div className="flex flex-col gap-[10px] p-[8px] ">
        {tasks.map((task, i) => (
          <TaskCard key={i} {...task} />
        ))}
      </div>
    </div>
  );
}
