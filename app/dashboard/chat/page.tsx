import { Suspense } from "react"
import { ChatWorkspace } from "@/components/chat/chat-workspace"

export default function DashboardChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[400px] items-center justify-center font-mono text-xs text-emerald-500">
          Carregando chat em tempo real...
        </div>
      }
    >
      <ChatWorkspace mode="dashboard" />
    </Suspense>
  )
}
