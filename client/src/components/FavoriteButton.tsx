
import { Button } from "@/components/ui/button";
import { Heart } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

interface FavoriteButtonProps {
    itemType: "city" | "activity" | "trip";
    itemId: string;
    itemData: any;
    className?: string;
    variant?: "default" | "ghost" | "outline" | "secondary";
    size?: "default" | "sm" | "lg" | "icon";
}

export function FavoriteButton({ itemType, itemId, itemData, className, variant = "ghost", size = "icon" }: FavoriteButtonProps) {
    const { user } = useAuth();
    const { favorites, addFavorite, removeFavorite, isAdding, isRemoving } = useFavorites();

    if (!user) return null;

    const favorite = favorites?.find(f => f.itemType === itemType && f.itemId === itemId);
    const isFavorited = !!favorite;
    const isLoading = isAdding || isRemoving;

    const toggleFavorite = (e: React.MouseEvent) => {
        e.stopPropagation(); // Prevent card clicks
        e.preventDefault();

        if (isLoading) return;

        if (isFavorited) {
            removeFavorite(favorite.id);
        } else {
            addFavorite({
                itemType,
                itemId,
                itemData,
            });
        }
    };

    return (
        <Button
            variant={variant}
            size={size}
            className={cn("rounded-full transition-colors", className)}
            onClick={toggleFavorite}
            disabled={isLoading}
        >
            <Heart
                className={cn(
                    "w-5 h-5 transition-all",
                    isFavorited ? "fill-red-500 text-red-500" : "text-muted-foreground hover:text-red-500"
                )}
            />
        </Button>
    );
}
