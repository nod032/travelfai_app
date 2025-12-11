
import { useFavorites } from "@/hooks/use-favorites";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FavoriteButton } from "@/components/FavoriteButton";
import { MapPin, Calendar, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";

export default function FavoritesPage() {
    const { favorites, isLoading } = useFavorites();

    const cities = favorites?.filter(f => f.itemType === 'city') || [];
    const activities = favorites?.filter(f => f.itemType === 'activity') || [];

    if (isLoading) {
        return (
            <div className="container mx-auto p-4 space-y-4">
                <div className="h-48 bg-muted animate-pulse rounded-lg" />
                <div className="h-48 bg-muted animate-pulse rounded-lg" />
            </div>
        );
    }

    return (
        <div className="container mx-auto p-4 md:p-8 max-w-7xl animate-fade-in">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-4xl font-bold font-playfair bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
                        Your Favorites
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        Places and experiences you love
                    </p>
                </div>
            </div>

            {!favorites?.length && (
                <Card className="text-center p-12">
                    <CardContent>
                        <h3 className="text-xl font-semibold mb-2">No favorites yet</h3>
                        <p className="text-muted-foreground mb-6">
                            Start exploring and save items you like to see them here.
                        </p>
                        <Link href="/">
                            <Button>Start Exploring</Button>
                        </Link>
                    </CardContent>
                </Card>
            )}

            {cities.length > 0 && (
                <section className="mb-12">
                    <h2 className="text-2xl font-bold font-playfair mb-6 flex items-center">
                        <MapPin className="w-6 h-6 mr-2 text-primary" />
                        Favorite Cities
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {cities.map((city) => {
                            const data = city.itemData as any;
                            return (
                                <Card key={city.id} className="group hover:shadow-lg transition-all duration-300">
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-xl font-playfair">
                                            {data.cityName}
                                        </CardTitle>
                                        <FavoriteButton itemType="city" itemId={city.itemId} itemData={data} />
                                    </CardHeader>
                                    <CardContent>
                                        <p className="text-sm text-muted-foreground line-clamp-3 mb-4">
                                            {data.recommendations}
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {data.highlights?.slice(0, 3).map((h: string, i: number) => (
                                                <span key={i} className="bg-secondary/10 text-secondary text-xs px-2 py-1 rounded-full">
                                                    {h}
                                                </span>
                                            ))}
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                </section>
            )}

            {activities.length > 0 && (
                <section>
                    <h2 className="text-2xl font-bold font-playfair mb-6 flex items-center">
                        <Calendar className="w-6 h-6 mr-2 text-primary" />
                        Favorite Activities
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {activities.map((activity) => {
                            const data = activity.itemData as any;
                            return (
                                <Card key={activity.id} className="group hover:shadow-lg transition-all duration-300">
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-lg font-medium">
                                            {data.name}
                                        </CardTitle>
                                        <FavoriteButton itemType="activity" itemId={activity.itemId} itemData={data} />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="flex items-center text-sm text-muted-foreground mb-2">
                                            <span className="font-semibold text-primary mr-2">
                                                {data.city}
                                            </span>
                                            • {data.category}
                                        </div>
                                        <p className="text-sm">
                                            Duration: {data.duration} min
                                        </p>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                </section>
            )}
        </div>
    );
}
