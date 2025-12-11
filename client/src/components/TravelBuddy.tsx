
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MessageCircle, X, Send, Sparkles, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface Message {
    id: string;
    role: "user" | "model";
    text: string;
    isInteractive?: boolean;
    options?: string[];
}

interface TravelBuddyProps {
    city: string;
}

export default function TravelBuddy({ cities = [] }: { cities?: string[] }) {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([
        {
            id: "intro",
            role: "model",
            text: `Hi! I'm your Travel Buddy for this trip. \n\nI can help you with: \n${cities.map(c => `• ${c}`).join("\n")}`,
        },
    ]);
    const [input, setInput] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const { toast } = useToast();

    // Auto-scroll to bottom
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isOpen]);

    const handleSend = async (text: string = input) => {
        if (!text.trim()) return;

        // Optimistically add user message
        const userMsg: Message = { id: Date.now().toString(), role: "user", text: text };
        setMessages((prev) => [...prev, userMsg]);
        setInput("");
        setIsLoading(true);

        try {
            // Prepare history for context
            const history = messages
                .filter(m => m.id !== "intro")
                .map(m => ({
                    role: m.role,
                    parts: m.text
                }));

            const res = await apiRequest("POST", "/api/chat", {
                message: text,
                cities, // Pass all valid cities
                history
            });

            const data = await res.json();

            // Handle the structured response from RAG
            // Expecting: { text: string, showCitySelector?: boolean }

            const aiMsg: Message = {
                id: (Date.now() + 1).toString(),
                role: "model",
                text: data.text
            };
            setMessages((prev) => [...prev, aiMsg]);

            // If the AI asks for clarification (showCitySelector), append a special "system" or "interactive" message
            if (data.showCitySelector) {
                const selectorMsg: Message = {
                    id: (Date.now() + 2).toString(),
                    role: "model",
                    text: "Select a city:", // Fallback text
                    isInteractive: true,
                    options: cities
                };
                setMessages((prev) => [...prev, selectorMsg]);
            }

        } catch (error) {
            toast({
                title: "Connection Error",
                description: "Could not reach the AI guide. Please try again.",
                variant: "destructive"
            });
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        className="fixed bottom-24 right-6 w-80 md:w-96 h-[500px] z-50 flex flex-col shadow-2xl rounded-2xl overflow-hidden border border-white/20 backdrop-blur-xl bg-white/80 ring-1 ring-black/5"
                    >
                        {/* Header */}
                        <div className="p-4 bg-gradient-to-r from-violet-600 to-indigo-600 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 bg-white/20 rounded-full">
                                    <Sparkles className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="font-semibold text-sm">Travel Buddy</h3>
                                    <div className="flex items-center gap-1 text-xs text-indigo-100">
                                        <MapPin className="w-3 h-3" />
                                        {cities.length > 1 ? "Multi-City Trip" : cities[0]}
                                    </div>
                                </div>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="hover:bg-white/20 text-white"
                                onClick={() => setIsOpen(false)}
                            >
                                <X className="w-5 h-5" />
                            </Button>
                        </div>

                        {/* Chat Area */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50" ref={scrollRef}>
                            {messages.map((msg) => (
                                <div key={msg.id} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                                    {/* Normal Message Bubble */}
                                    {(!msg.isInteractive) && (
                                        <div
                                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${msg.role === "user"
                                                ? "bg-violet-600 text-white rounded-br-none"
                                                : "bg-white text-slate-800 border border-slate-100 rounded-bl-none"
                                                }`}
                                        >
                                            <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                                        </div>
                                    )}

                                    {/* Interactive Options (Buttons) */}
                                    {msg.isInteractive && msg.options && (
                                        <div className="flex flex-wrap gap-2 mt-2 ml-1">
                                            {msg.options.map((option) => (
                                                <Button
                                                    key={option}
                                                    variant="outline"
                                                    size="sm"
                                                    className="rounded-full bg-white hover:bg-violet-50 hover:text-violet-600 hover:border-violet-200 transition-colors"
                                                    onClick={() => handleSend(option)}
                                                >
                                                    {option}
                                                </Button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}

                            {isLoading && (
                                <div className="flex justify-start">
                                    <div className="bg-white border border-slate-100 rounded-2xl rounded-bl-none px-4 py-3 shadow-sm flex gap-1">
                                        <motion.div
                                            className="w-1.5 h-1.5 bg-violet-400 rounded-full"
                                            animate={{ y: [0, -5, 0] }}
                                            transition={{ duration: 0.6, repeat: Infinity }}
                                        />
                                        <motion.div
                                            className="w-1.5 h-1.5 bg-violet-400 rounded-full"
                                            animate={{ y: [0, -5, 0] }}
                                            transition={{ duration: 0.6, repeat: Infinity, delay: 0.2 }}
                                        />
                                        <motion.div
                                            className="w-1.5 h-1.5 bg-violet-400 rounded-full"
                                            animate={{ y: [0, -5, 0] }}
                                            transition={{ duration: 0.6, repeat: Infinity, delay: 0.4 }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Input Area */}
                        <div className="p-4 bg-white border-t border-slate-100">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    handleSend();
                                }}
                                className="flex gap-2"
                            >
                                <Input
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    placeholder="Ask for tips..."
                                    className="rounded-full bg-slate-50 border-slate-200 focus:ring-violet-500"
                                />
                                <Button
                                    type="submit"
                                    size="icon"
                                    className="rounded-full bg-violet-600 hover:bg-violet-700 w-10 h-10 shrink-0"
                                    disabled={isLoading || !input.trim()}
                                >
                                    <Send className="w-4 h-4 text-white" />
                                </Button>
                            </form>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Trigger Button */}
            {!isOpen && (
                <motion.button
                    initial={{ scale: 0, rotate: -20 }}
                    animate={{ scale: 1, rotate: 0 }}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setIsOpen(true)}
                    className="fixed bottom-6 right-6 w-14 h-14 bg-gradient-to-tr from-violet-600 to-fuchsia-600 rounded-full shadow-lg shadow-violet-500/30 flex items-center justify-center text-white z-50 group border-2 border-white/20"
                >
                    <MessageCircle className="w-7 h-7 group-hover:animate-pulse" />
                </motion.button>
            )}
        </>
    );
}
