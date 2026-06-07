import { useState, useRef, useEffect } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { Send, User, Bot, Plus, Trash2, Menu, X, LayoutDashboard, Map as MapIcon, Activity } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { GraphPanel } from "../../components/Dashboard/GraphPanel"
import { ProgressTab } from "../../components/Dashboard/ProgressTab"

export const Route = createFileRoute("/_layout/chat")({
  component: Dashboard,
  head: () => ({
    meta: [
      {
        title: "Dashboard Học tập - EKG Bot",
      },
    ],
  }),
})

type Message = {
  id?: string
  role: "user" | "assistant"
  content: string
}

type ChatSessionPublic = {
  id: string
  title: string
  user_id: string
  created_at: string
}

const getBaseUrl = () => `http://${window.location.hostname}:8000`
const getHeaders = () => {
  const token = localStorage.getItem("access_token")
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

function Dashboard() {
  const queryClient = useQueryClient()
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const hasInitialized = useRef(false)
  const isStreaming = useRef(false)

  const { data: sessionsData } = useQuery<{ data: ChatSessionPublic[] }, Error>({
    queryKey: ["chatSessions"],
    queryFn: async () => {
      const res = await fetch(`${getBaseUrl()}/api/v1/chat/sessions`, { headers: getHeaders() })
      if (!res.ok) throw new Error("Failed to fetch sessions")
      return res.json()
    },
  })

  useEffect(() => {
    if (sessionsData?.data && sessionsData.data.length > 0 && !hasInitialized.current) {
      setCurrentSessionId(sessionsData.data[0].id)
      hasInitialized.current = true
    }
  }, [sessionsData])

  useQuery<{ data: Message[] }, Error>({
    queryKey: ["chatMessages", currentSessionId],
    queryFn: async () => {
      if (!currentSessionId) return { data: [] }
      const res = await fetch(`${getBaseUrl()}/api/v1/chat/sessions/${currentSessionId}/messages`, { headers: getHeaders() })
      if (!res.ok) throw new Error("Failed to fetch messages")
      const msgs = await res.json()
      if (!isStreaming.current) {
        setMessages(msgs.data as Message[])
      }
      return msgs
    },
    enabled: !!currentSessionId,
  })

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading])

  const createSessionMutation = useMutation<ChatSessionPublic, Error, string>({
    mutationFn: async (title: string) => {
      const res = await fetch(`${getBaseUrl()}/api/v1/chat/sessions`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ title }),
      })
      if (!res.ok) throw new Error("Failed to create session")
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chatSessions"] })
    },
  })

  const deleteSessionMutation = useMutation<{ message: string }, Error, string>({
    mutationFn: async (id: string) => {
      const res = await fetch(`${getBaseUrl()}/api/v1/chat/sessions/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      })
      if (!res.ok) throw new Error("Failed to delete session")
      return res.json()
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ["chatSessions"] })
      if (currentSessionId === id) {
        setCurrentSessionId(null)
        setMessages([])
      }
    },
  })

  const handleNewChat = () => {
    setCurrentSessionId(null)
    setMessages([])
    setIsSidebarOpen(false)
  }

  const handleDeleteSession = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    deleteSessionMutation.mutate(id)
  }

  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return

    const userMessage: Message = { role: "user", content: text }
    setMessages((prev) => [...prev, userMessage])
    setIsLoading(true)
    isStreaming.current = true

    let sessionIdToUse = currentSessionId
    if (!sessionIdToUse) {
      try {
        const newSession = await createSessionMutation.mutateAsync(userMessage.content.substring(0, 30))
        sessionIdToUse = newSession.id
        setCurrentSessionId(sessionIdToUse)
      } catch (error) {
        const e = error as Error
        setMessages((prev) => [
          ...prev, 
          { role: "assistant", content: `Lỗi tạo đoạn chat: ${e.message}. Vui lòng thử lại.` }
        ])
        setIsLoading(false)
        isStreaming.current = false
        return
      }
    }

    try {
      const response = await fetch(`${getBaseUrl()}/api/v1/chat/sessions/${sessionIdToUse}/stream`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ message: userMessage.content }),
      })

      if (!response.ok) {
        throw new Error("Lỗi kết nối tới server")
      }
      
      const reader = response.body?.getReader()
      const decoder = new TextDecoder("utf-8")
      let done = false
      let fullContent = ""

      while (reader && !done) {
        const { value, done: doneReading } = await reader.read()
        done = doneReading
        const chunkValue = decoder.decode(value, { stream: true })
        if (chunkValue) {
          fullContent += chunkValue
          setMessages((prev) => {
            const lastMessage = prev[prev.length - 1]
            if (lastMessage?.role === "user") {
              return [...prev, { role: "assistant", content: fullContent }]
            }
            const newMessages = [...prev]
            newMessages[newMessages.length - 1].content = fullContent
            return newMessages
          })
        }
      }

      setMessages((prev) => {
        const lastMessage = prev[prev.length - 1]
        if (lastMessage?.role === "user") {
          return [...prev, { role: "assistant", content: fullContent }]
        }
        return prev
      })
      
      queryClient.invalidateQueries({ queryKey: ["chatSessions"] })
    } catch (error) {
      const e = error as Error
      setMessages((prev) => [
        ...prev, 
        { role: "assistant", content: `Lỗi: ${e.message}. Vui lòng thử lại sau.` }
      ])
    } finally {
      setIsLoading(false)
      isStreaming.current = false
      if (sessionIdToUse) {
        queryClient.invalidateQueries({ queryKey: ["chatMessages", sessionIdToUse] })
      }
    }
  }

  const handleSend = () => {
    if (!input.trim()) return;
    const text = input;
    setInput("");
    sendMessage(text);
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleNodeClick = (courseId: string, courseName: string) => {
    const query = `Cho tôi biết thông tin chi tiết về môn ${courseId} - ${courseName}`;
    sendMessage(query);
  }

  const latestAssistantMessage = messages.slice().reverse().find(m => m.role === "assistant")?.content;


  return (
    <div className="flex h-[calc(100vh-5rem)] p-2 md:p-4 gap-4 animate-in fade-in duration-500">
      
      {/* Left Panel: Chatbot (40%) */}
      <div className="w-full lg:w-[40%] flex flex-col rounded-xl overflow-hidden glass-panel border border-primary/20 shadow-lg relative bg-background/50">
        
        {/* Chat Header with mobile sidebar toggle */}
        <div className="flex items-center justify-between p-3 border-b border-white/10 bg-card/40 backdrop-blur-md">
          <div className="flex items-center gap-2 font-semibold">
            <LayoutDashboard className="w-5 h-5 text-primary" />
            Trợ lý Học tập
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
            {isSidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </Button>
        </div>

        {/* Floating Sessions Sidebar (Hidden by default, triggered by Menu) */}
        {isSidebarOpen && (
          <div className="absolute top-14 left-0 right-0 bottom-0 bg-background/95 backdrop-blur-xl z-20 flex flex-col p-4 animate-in slide-in-from-top-2">
            <Button onClick={handleNewChat} className="w-full flex items-center gap-2 justify-start mb-4 shadow-md" variant="default">
              <Plus className="w-4 h-4" />
              Tạo đoạn chat mới
            </Button>
            <div className="flex-1 overflow-y-auto space-y-1">
              {sessionsData?.data?.map((session: ChatSessionPublic) => (
                <div 
                  key={session.id}
                  onClick={() => { setCurrentSessionId(session.id); setIsSidebarOpen(false); }}
                  className={`flex items-center justify-between p-3 rounded-lg cursor-pointer text-sm transition-colors ${currentSessionId === session.id ? 'bg-secondary' : 'hover:bg-muted'}`}
                >
                  <span className="truncate flex-1">{session.title}</span>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-6 w-6 opacity-50 hover:opacity-100 hover:text-destructive shrink-0 ml-2"
                    onClick={(e) => handleDeleteSession(e, session.id)}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              {(!sessionsData?.data || sessionsData.data.length === 0) && (
                <div className="text-sm text-muted-foreground text-center p-4">Chưa có đoạn chat nào</div>
              )}
            </div>
          </div>
        )}

        {/* Chat Messages */}
        <div className="flex-1 p-4 overflow-y-auto">
          <div className="space-y-6">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-4">
                <div className="w-16 h-16 bg-gradient-to-tr from-primary/20 to-accent/20 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-primary/10">
                  <Bot className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Xin chào!</h3>
                <p className="text-sm text-muted-foreground max-w-[250px]">
                  Bạn có thể hỏi tôi về lộ trình học tập, hoặc yêu cầu so sánh chương trình đào tạo.
                </p>
                <div className="grid grid-cols-1 gap-2 mt-4 text-xs w-full max-w-sm">
                  <Button variant="outline" className="h-auto p-3 justify-start text-left whitespace-normal" onClick={() => setInput("Môn Trí tuệ nhân tạo (CMP169) yêu cầu những môn học tiên quyết nào?")}>
                    Môn Trí tuệ nhân tạo yêu cầu môn tiên quyết nào?
                  </Button>
                  <Button variant="outline" className="h-auto p-3 justify-start text-left whitespace-normal" onClick={() => setInput("Hãy vạch ra cho tôi lộ trình để học được môn Lập trình mạng máy tính.")}>
                    Lộ trình để học Lập trình mạng máy tính?
                  </Button>
                </div>
              </div>
            )}
            
            {messages.map((msg, index) => (
              <div key={index} className={`flex gap-3 animate-in slide-in-from-bottom-2 fade-in duration-300 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                <Avatar className="w-8 h-8 border shrink-0">
                  {msg.role === "user" ? (
                    <AvatarFallback className="bg-primary text-primary-foreground"><User className="w-4 h-4" /></AvatarFallback>
                  ) : (
                    <AvatarFallback className="bg-secondary text-secondary-foreground"><Bot className="w-4 h-4" /></AvatarFallback>
                  )}
                </Avatar>
                
                <div className={`px-4 py-3 rounded-2xl max-w-[85%] shadow-sm text-sm ${
                  msg.role === "user" 
                    ? "bg-gradient-to-r from-primary to-accent text-primary-foreground rounded-tr-sm" 
                    : "bg-card/60 backdrop-blur-md border border-white/5 rounded-tl-sm"
                }`}>
                  {msg.role === "assistant" ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-pre:p-0">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>
              </div>
            ))}
            
            {isLoading && messages.length > 0 && messages[messages.length - 1].role === "user" && (
              <div className="flex gap-3 animate-in fade-in duration-300">
                <Avatar className="w-8 h-8 border shrink-0">
                  <AvatarFallback className="bg-secondary"><Bot className="w-4 h-4" /></AvatarFallback>
                </Avatar>
                <div className="px-4 py-3 rounded-2xl bg-card/60 backdrop-blur-md border border-white/5 rounded-tl-sm flex items-center gap-2">
                  <div className="flex space-x-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '-0.32s' }}></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '-0.16s' }}></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce"></div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="p-3 border-t border-white/10 bg-card/40 backdrop-blur-md relative">
          <div className="relative flex items-center">
            <textarea 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Nhập câu hỏi (Shift+Enter xuống dòng)..."
              className="flex min-h-[50px] w-full rounded-xl border border-input/50 bg-background/60 px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-all resize-none pr-10"
              rows={2}
            />
            <Button 
              size="icon" 
              className="absolute right-1.5 bottom-1.5 h-8 w-8 rounded-full shadow-md transition-transform hover:scale-110 active:scale-95" 
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
            >
              <Send className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Right Panel: Interactive Dashboard (60%) */}
      <div className="hidden lg:flex w-[60%] flex-col rounded-xl overflow-hidden glass-panel border border-primary/20 shadow-lg bg-background/50">
        <Tabs defaultValue="graph" className="w-full h-full flex flex-col">
          <div className="px-4 py-3 border-b border-white/10 bg-card/40 backdrop-blur-md flex items-center justify-between">
            <TabsList className="bg-background/50 border border-white/5">
              <TabsTrigger value="graph" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                <MapIcon className="w-4 h-4" />
                Lộ trình Động
              </TabsTrigger>
              <TabsTrigger value="progress" className="gap-2 data-[state=active]:bg-yellow-500/20 data-[state=active]:text-yellow-500">
                <Activity className="w-4 h-4" />
                Tiến độ
              </TabsTrigger>
            </TabsList>
            <div className="text-xs font-medium text-muted-foreground">
              EKG Visualization System
            </div>
          </div>
          
          <div className="flex-1 overflow-hidden relative">
            <TabsContent value="graph" className="h-full m-0 p-0 border-none data-[state=active]:flex flex-col">
              <GraphPanel latestMessage={latestAssistantMessage} onNodeClick={handleNodeClick} />
            </TabsContent>
            <TabsContent value="progress" className="h-full m-0 data-[state=active]:flex flex-col">
              <ProgressTab />
            </TabsContent>
          </div>
        </Tabs>
      </div>

    </div>
  )
}


