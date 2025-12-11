import { Switch, Route } from "wouter"
import { queryClient } from "./lib/queryClient"
import { QueryClientProvider } from "@tanstack/react-query"
import { Toaster } from "@/components/ui/toaster"
import { TooltipProvider } from "@/components/ui/tooltip"
import NotFound from "@/pages/not-found"
import Home from "@/pages/home"
import Favorites from "@/pages/favorites-page"
import SharedTrip from "@/pages/SharedTrip"
import SavedTripsPage from "@/pages/saved-trips"
import AuthPage from "@/pages/auth-page"
import AppHeader from "@/components/AppHeader"
import { AuthProvider } from "@/hooks/use-auth"
import { ProtectedRoute } from "./lib/protected-route"

function Router() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader />
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/auth" component={AuthPage} />
        <ProtectedRoute path="/favorites" component={Favorites} />
        <ProtectedRoute path="/saved-trips" component={SavedTripsPage} />
        <Route path="/shared-trip" component={SharedTrip} />
        <Route component={NotFound} />
      </Switch>
    </div>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
