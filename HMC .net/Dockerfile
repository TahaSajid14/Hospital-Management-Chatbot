# Build stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Copy csproj first for efficient layer caching
COPY ["HMC .net/HMC .net.csproj", "HMC .net/"]
RUN dotnet restore "HMC .net/HMC .net.csproj"

# Copy remaining source and publish
COPY . .
WORKDIR "/src/HMC .net"
RUN dotnet publish "HMC .net.csproj" -c Release -o /app/publish --no-restore

# Runtime stage
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=8080

COPY --from=build /app/publish .
EXPOSE 8080

CMD ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet 'HMC .net.dll'"]
