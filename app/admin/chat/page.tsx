import { Suspense } from "react"
import { ChatWorkspace } from "@/components/chat/chat-workspace"

export default function AdminChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[400px] items-center justify-center font-mono text-xs text-purple-400">
          Carregando central de mediação e chat...
        </div>
      }
    >
      <ChatWorkspace mode="admin" />
    </Suspense>
  )
}
