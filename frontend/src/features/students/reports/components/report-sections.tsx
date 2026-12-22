type Props = {
  sections: { title: string; content: string }[]
}

export function ReportSections({ sections }: Props) {
  return (
    <div className="max-h-[28rem] space-y-4 overflow-y-auto">
      {sections.map((section, index) => (
        <section key={index}>
          <h4 className="text-sm font-bold text-blue-950">{section.title}</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">{section.content}</p>
        </section>
      ))}
    </div>
  )
}
