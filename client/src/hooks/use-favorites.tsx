
import { useQuery, useMutation } from "@tanstack/react-query";
import { Favorite, InsertFavorite } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export function useFavorites() {
    const { toast } = useToast();

    const { data: favorites, isLoading } = useQuery<Favorite[]>({
        queryKey: ["/api/favorites"],
    });

    const addFavoriteMutation = useMutation({
        mutationFn: async (newFavorite: Omit<InsertFavorite, "userId">) => {
            const res = await apiRequest("POST", "/api/favorites", newFavorite);
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/favorites"] });
            toast({
                title: "Added to favorites",
                description: "Item saved to your favorites list.",
            });
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to add favorite",
                variant: "destructive",
                description: error.message,
            });
        },
    });

    const removeFavoriteMutation = useMutation({
        mutationFn: async (id: number) => {
            await apiRequest("DELETE", `/api/favorites/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/favorites"] });
            toast({
                title: "Removed from favorites",
                description: "Item removed from your favorites list.",
            });
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to remove favorite",
                variant: "destructive",
                description: error.message,
            });
        },
    });

    const isFavorite = (itemId: string) => {
        return favorites?.some((f) => f.itemId === itemId);
    };

    return {
        favorites,
        isLoading,
        addFavorite: addFavoriteMutation.mutate,
        removeFavorite: removeFavoriteMutation.mutate,
        isFavorite,
        isAdding: addFavoriteMutation.isPending,
        isRemoving: removeFavoriteMutation.isPending
    };
}
