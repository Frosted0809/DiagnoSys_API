using System.Text.Json.Serialization;
using DiagnoSys_API.Data;
using DiagnoSys_API.Mapping;
using DiagnoSys_API.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
        options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    });

builder.Services.AddDbContext<DiagnoSysDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.AddAutoMapper(cfg => cfg.AddProfile<MappingProfile>());
builder.Services.AddMemoryCache();
builder.Services.AddScoped<IPatientIdGenerator, PatientIdGenerator>();
builder.Services.AddHttpClient<IClinicRagService, ClinicRagService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(45);
});

// Allow your upcoming frontend (Vite: 5173, React/Next: 3000, Blazor: 5000/7000)
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins(
                "http://localhost:5173",
                "https://localhost:5173",
                "http://localhost:3000",
                "https://localhost:7001")
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    // Keeping HTTPS redirection outside Dev prevents CORS preflight 307 redirect errors on local HTTP calls
    app.UseHttpsRedirection();
}

app.UseCors("AllowFrontend");
app.UseDefaultFiles(); // Automatically serves wwwroot/index.html at "/"
app.UseStaticFiles();  // Enables serving static HTML/CSS/JS from wwwroot
app.UseAuthorization();
app.MapControllers();
app.Run();