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

ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .
EXPOSE 8080

ENTRYPOINT ["dotnet", "HMC .net.dll"]
