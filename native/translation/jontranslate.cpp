#include <ctranslate2/translator.h>
#include <sentencepiece_processor.h>

#include <algorithm>
#include <cstdint>
#include <iostream>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

#include <fcntl.h>
#include <io.h>

namespace {
constexpr std::string_view kLanguageCodes[] = {
  "af", "am", "ar", "ast", "az", "ba", "be", "bg", "bn", "br", "bs", "ca", "ceb", "cs", "cy", "da", "de", "el", "en", "es", "et", "fa", "ff", "fi", "fr", "fy", "ga", "gd", "gl", "gu", "ha", "he", "hi", "hr", "ht", "hu", "hy", "id", "ig", "ilo", "is", "it", "ja", "jv", "ka", "kk", "km", "kn", "ko", "lb", "lg", "ln", "lo", "lt", "lv", "mg", "mk", "ml", "mn", "mr", "ms", "my", "ne", "nl", "no", "ns", "oc", "or", "pa", "pl", "ps", "pt", "ro", "ru", "sd", "si", "sk", "sl", "so", "sq", "sr", "ss", "su", "sv", "sw", "ta", "th", "tl", "tn", "tr", "uk", "ur", "uz", "vi", "wo", "xh", "yi", "yo", "zh", "zu"
};

bool supportedLanguage(std::string_view value) {
  return std::find(std::begin(kLanguageCodes), std::end(kLanguageCodes), value) != std::end(kLanguageCodes);
}

void appendUtf8(std::string& out, uint32_t codepoint) {
  if (codepoint <= 0x7f) out.push_back(static_cast<char>(codepoint));
  else if (codepoint <= 0x7ff) {
    out.push_back(static_cast<char>(0xc0 | (codepoint >> 6)));
    out.push_back(static_cast<char>(0x80 | (codepoint & 0x3f)));
  } else if (codepoint <= 0xffff) {
    out.push_back(static_cast<char>(0xe0 | (codepoint >> 12)));
    out.push_back(static_cast<char>(0x80 | ((codepoint >> 6) & 0x3f)));
    out.push_back(static_cast<char>(0x80 | (codepoint & 0x3f)));
  } else {
    out.push_back(static_cast<char>(0xf0 | (codepoint >> 18)));
    out.push_back(static_cast<char>(0x80 | ((codepoint >> 12) & 0x3f)));
    out.push_back(static_cast<char>(0x80 | ((codepoint >> 6) & 0x3f)));
    out.push_back(static_cast<char>(0x80 | (codepoint & 0x3f)));
  }
}

class JsonReader {
 public:
  explicit JsonReader(std::string_view input) : input_(input) {}

  std::string string() {
    whitespace();
    expect('"');
    std::string output;
    while (position_ < input_.size()) {
      const char c = input_[position_++];
      if (c == '"') return output;
      if (static_cast<unsigned char>(c) < 0x20) throw std::runtime_error("Controle inválido em string JSON.");
      if (c != '\\') { output.push_back(c); continue; }
      if (position_ == input_.size()) throw std::runtime_error("Escape JSON incompleto.");
      const char escape = input_[position_++];
      switch (escape) {
        case '"': output.push_back('"'); break;
        case '\\': output.push_back('\\'); break;
        case '/': output.push_back('/'); break;
        case 'b': output.push_back('\b'); break;
        case 'f': output.push_back('\f'); break;
        case 'n': output.push_back('\n'); break;
        case 'r': output.push_back('\r'); break;
        case 't': output.push_back('\t'); break;
        case 'u': {
          uint32_t codepoint = hex4();
          if (codepoint >= 0xd800 && codepoint <= 0xdbff) {
            expect('\\'); expect('u');
            const uint32_t low = hex4();
            if (low < 0xdc00 || low > 0xdfff) throw std::runtime_error("Par substituto Unicode inválido.");
            codepoint = 0x10000 + ((codepoint - 0xd800) << 10) + (low - 0xdc00);
          } else if (codepoint >= 0xdc00 && codepoint <= 0xdfff) {
            throw std::runtime_error("Par substituto Unicode isolado.");
          }
          appendUtf8(output, codepoint);
          break;
        }
        default: throw std::runtime_error("Escape JSON inválido.");
      }
    }
    throw std::runtime_error("String JSON não terminada.");
  }

  void segments(std::vector<std::string>& result) {
    whitespace(); expect('['); whitespace();
    if (take(']')) return;
    for (;;) {
      if (result.size() >= 100000) throw std::runtime_error("Quantidade de segmentos excede o limite.");
      result.push_back(string()); whitespace();
      if (take(']')) return;
      expect(',');
    }
  }

  bool done() { whitespace(); return position_ == input_.size(); }

 private:
  uint32_t hex4() {
    if (position_ + 4 > input_.size()) throw std::runtime_error("Escape Unicode incompleto.");
    uint32_t result = 0;
    for (int i = 0; i < 4; ++i) {
      const char c = input_[position_++];
      result <<= 4;
      if (c >= '0' && c <= '9') result += c - '0';
      else if (c >= 'a' && c <= 'f') result += c - 'a' + 10;
      else if (c >= 'A' && c <= 'F') result += c - 'A' + 10;
      else throw std::runtime_error("Dígito hexadecimal inválido.");
    }
    return result;
  }
  void whitespace() { while (position_ < input_.size() && (input_[position_] == ' ' || input_[position_] == '\t' || input_[position_] == '\r' || input_[position_] == '\n')) ++position_; }
  bool take(char c) { whitespace(); if (position_ < input_.size() && input_[position_] == c) { ++position_; return true; } return false; }
  void expect(char c) { whitespace(); if (position_ >= input_.size() || input_[position_++] != c) throw std::runtime_error("Estrutura JSON inválida."); }
  void expect(std::string_view value) { for (const char c : value) { if (position_ >= input_.size() || input_[position_++] != c) throw std::runtime_error("Escape JSON inválido."); } }
  std::string_view input_;
  size_t position_ = 0;
};

struct Request {
  std::string source;
  std::string target;
  size_t threads = 1;
  std::vector<std::string> segments;
};

Request readRequest(std::string_view input) {
  Request request;
  bool sourceSeen = false, targetSeen = false, segmentsSeen = false;
  JsonReader reader(input);
  if (input.empty() || input.front() != '{') throw std::runtime_error("A entrada deve ser um objeto JSON.");
  // The application serializes a fixed schema. Unknown keys are rejected to keep the
  // process protocol narrow and prevent accepting arbitrary configuration.
  size_t position = 1;
  while (position < input.size() && (input[position] == ' ' || input[position] == '\r' || input[position] == '\n' || input[position] == '\t')) ++position;
  if (position < input.size() && input[position] == '}') throw std::runtime_error("A solicitação está vazia.");
  // Parse the fixed object shape emitted by Electron: source, target, threads, segments.
  // Rebuild a reader over each value after using this strict field parser.
  std::string_view rest = input.substr(position);
  (void)reader;
  auto consumeString = [](std::string_view& value) {
    JsonReader parser(value);
    const auto result = parser.string();
    size_t consumed = 0;
    // Strings are located by a dedicated scanner below; this helper is intentionally unused.
    (void)consumed;
    return result;
  };
  (void)rest; (void)consumeString;
  // Parse the JSON string values with the same UTF-8 and escape handling as the top-level reader.
  class ObjectReader {
   public:
    explicit ObjectReader(std::string_view value) : s(value) {}
    void parse(Request& out, bool& sourceOk, bool& targetOk, bool& segmentsOk) {
      expect('{');
      for (;;) {
        ws(); if (take('}')) break;
        const auto key = str(); expect(':');
        if (key == "source") { out.source = str(); sourceOk = true; }
        else if (key == "target") { out.target = str(); targetOk = true; }
        else if (key == "threads") { out.threads = integer(); }
        else if (key == "segments") { array(out.segments); segmentsOk = true; }
        else throw std::runtime_error("Campo JSON não reconhecido.");
        ws(); if (take('}')) break; expect(',');
      }
      ws(); if (i != s.size()) throw std::runtime_error("Dados após o objeto JSON.");
    }
   private:
    void ws() { while (i < s.size() && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) ++i; }
    bool take(char c) { ws(); if (i < s.size() && s[i] == c) { ++i; return true; } return false; }
    void expect(char c) { ws(); if (i >= s.size() || s[i++] != c) throw std::runtime_error("Estrutura JSON inválida."); }
    uint32_t hex4() {
      if (i + 4 > s.size()) throw std::runtime_error("Escape Unicode incompleto.");
      uint32_t n = 0;
      for (int k = 0; k < 4; ++k) { const char c = s[i++]; n <<= 4; if (c >= '0' && c <= '9') n += c - '0'; else if (c >= 'a' && c <= 'f') n += c - 'a' + 10; else if (c >= 'A' && c <= 'F') n += c - 'A' + 10; else throw std::runtime_error("Escape Unicode inválido."); }
      return n;
    }
    std::string str() {
      ws(); expect('"'); std::string out;
      while (i < s.size()) {
        const char c = s[i++]; if (c == '"') return out;
        if (static_cast<unsigned char>(c) < 0x20) throw std::runtime_error("Controle inválido em string JSON.");
        if (c != '\\') { out.push_back(c); continue; }
        if (i >= s.size()) throw std::runtime_error("Escape JSON incompleto.");
        switch (s[i++]) {
          case '"': out.push_back('"'); break; case '\\': out.push_back('\\'); break; case '/': out.push_back('/'); break;
          case 'b': out.push_back('\b'); break; case 'f': out.push_back('\f'); break; case 'n': out.push_back('\n'); break; case 'r': out.push_back('\r'); break; case 't': out.push_back('\t'); break;
          case 'u': { uint32_t cp = hex4(); if (cp >= 0xd800 && cp <= 0xdbff) { expect('\\'); expect('u'); const auto low = hex4(); if (low < 0xdc00 || low > 0xdfff) throw std::runtime_error("Par substituto inválido."); cp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00); } else if (cp >= 0xdc00 && cp <= 0xdfff) throw std::runtime_error("Par substituto isolado."); appendUtf8(out, cp); break; }
          default: throw std::runtime_error("Escape JSON inválido.");
        }
      }
      throw std::runtime_error("String JSON não terminada.");
    }
    size_t integer() { ws(); const size_t start = i; while (i < s.size() && s[i] >= '0' && s[i] <= '9') ++i; if (start == i) throw std::runtime_error("Número de threads inválido."); return static_cast<size_t>(std::stoull(std::string(s.substr(start, i - start)))); }
    void array(std::vector<std::string>& out) { expect('['); if (take(']')) return; for (;;) { if (out.size() >= 100000) throw std::runtime_error("Quantidade de segmentos excede o limite."); out.push_back(str()); if (take(']')) return; expect(','); } }
    std::string_view s; size_t i = 0;
  } parser(input);
  parser.parse(request, sourceSeen, targetSeen, segmentsSeen);
  if (!sourceSeen || !targetSeen || !segmentsSeen) throw std::runtime_error("A solicitação não contém os campos obrigatórios.");
  if (!supportedLanguage(request.source) || !supportedLanguage(request.target)) throw std::runtime_error("Código de idioma incompatível com M2M100.");
  if (request.threads < 1 || request.threads > 16) throw std::runtime_error("Número de threads fora do limite autorizado.");
  return request;
}

void writeJsonString(std::string_view value) {
  std::cout << '"';
  for (const unsigned char c : value) {
    switch (c) {
      case '"': std::cout << "\\\""; break;
      case '\\': std::cout << "\\\\"; break;
      case '\b': std::cout << "\\b"; break;
      case '\f': std::cout << "\\f"; break;
      case '\n': std::cout << "\\n"; break;
      case '\r': std::cout << "\\r"; break;
      case '\t': std::cout << "\\t"; break;
      default: if (c < 0x20) { const char hex[] = "0123456789abcdef"; std::cout << "\\u00" << hex[c >> 4] << hex[c & 0x0f]; } else std::cout << static_cast<char>(c);
    }
  }
  std::cout << '"';
}

std::vector<std::string> splitPieces(const std::vector<std::string>& pieces, size_t start, size_t end, sentencepiece::SentencePieceProcessor& processor) {
  std::vector<std::string> chunk(pieces.begin() + static_cast<std::ptrdiff_t>(start), pieces.begin() + static_cast<std::ptrdiff_t>(end));
  return chunk;
}

std::vector<std::string> tokenizeSegments(const Request& request, sentencepiece::SentencePieceProcessor& processor, std::vector<size_t>& owners) {
  std::vector<std::string> inputs;
  const std::string prefix = "__" + request.source + "__";
  for (size_t i = 0; i < request.segments.size(); ++i) {
    std::vector<std::string> pieces;
    const auto status = processor.Encode(request.segments[i], &pieces);
    if (!status.ok()) throw std::runtime_error("SentencePiece não conseguiu tokenizar um segmento.");
    if (pieces.empty()) { inputs.emplace_back(); owners.push_back(i); continue; }
    constexpr size_t kMaxPieces = 900;
    for (size_t start = 0; start < pieces.size(); start += kMaxPieces) {
      const size_t end = std::min(start + kMaxPieces, pieces.size());
      const auto chunk = splitPieces(pieces, start, end, processor);
      std::string encoded = prefix;
      encoded.append("\x1f");
      for (const auto& piece : chunk) { encoded.append(piece); encoded.push_back('\x1f'); }
      encoded.append("</s>");
      inputs.push_back(std::move(encoded)); owners.push_back(i);
    }
  }
  return inputs;
}

std::string translate(const std::string& modelPath, const std::string& tokenizerPath, const Request& request) {
  sentencepiece::SentencePieceProcessor processor;
  const auto loaded = processor.Load(tokenizerPath);
  if (!loaded.ok()) throw std::runtime_error("Não foi possível carregar o vocabulário SentencePiece.");

  std::vector<size_t> owners;
  const auto encoded = tokenizeSegments(request, processor, owners);
  std::vector<std::string> translations(request.segments.size());
  std::vector<size_t> nonEmptyIndices;
  std::vector<std::vector<std::string>> source;
  for (size_t i = 0; i < encoded.size(); ++i) {
    if (encoded[i].empty()) continue;
    std::vector<std::string> tokens;
    size_t start = 0;
    while (start < encoded[i].size()) {
      const size_t end = encoded[i].find('\x1f', start);
      if (end == std::string::npos) { tokens.push_back(encoded[i].substr(start)); break; }
      tokens.push_back(encoded[i].substr(start, end - start)); start = end + 1;
    }
    source.push_back(std::move(tokens)); nonEmptyIndices.push_back(i);
  }

  ctranslate2::ReplicaPoolConfig poolConfig;
  poolConfig.num_threads_per_replica = request.threads;
  ctranslate2::Translator translator(modelPath, ctranslate2::Device::CPU, ctranslate2::ComputeType::INT8, {0}, false, poolConfig);
  ctranslate2::TranslationOptions options;
  options.beam_size = 2;
  options.max_input_length = 1024;
  options.max_decoding_length = 1024;
  options.return_end_token = true;

  const std::string targetToken = "__" + request.target + "__";
  constexpr size_t kBatchSize = 8;
  std::vector<std::string> translatedChunks(encoded.size());
  for (size_t batchStart = 0; batchStart < source.size(); batchStart += kBatchSize) {
    const size_t batchEnd = std::min(batchStart + kBatchSize, source.size());
    std::vector<std::vector<std::string>> batch(source.begin() + static_cast<std::ptrdiff_t>(batchStart), source.begin() + static_cast<std::ptrdiff_t>(batchEnd));
    std::vector<std::vector<std::string>> prefixes(batch.size(), std::vector<std::string>{targetToken});
    const auto results = translator.translate_batch(batch, prefixes, options, kBatchSize);
    for (size_t j = 0; j < results.size(); ++j) {
      const auto& hypotheses = results[j].hypotheses;
      if (hypotheses.empty()) throw std::runtime_error("O motor não retornou hipótese de tradução.");
      std::vector<std::string> pieces = hypotheses.front();
      if (!pieces.empty() && pieces.front() == targetToken) pieces.erase(pieces.begin());
      if (pieces.empty() || pieces.back() != "</s>") throw std::runtime_error("A tradução excedeu o limite de geração e foi descartada.");
      pieces.pop_back();
      std::string decoded;
      const auto status = processor.Decode(pieces, &decoded);
      if (!status.ok()) throw std::runtime_error("SentencePiece não conseguiu decodificar a tradução.");
      translatedChunks[nonEmptyIndices[batchStart + j]] = std::move(decoded);
    }
    std::cout << "{\"type\":\"progress\",\"completed\":" << batchEnd << ",\"total\":" << source.size() << "}\n" << std::flush;
  }

  for (size_t chunk = 0; chunk < translatedChunks.size(); ++chunk) {
    const size_t owner = owners[chunk];
    if (translatedChunks[chunk].empty()) continue;
    if (!translations[owner].empty()) translations[owner].push_back(' ');
    translations[owner].append(translatedChunks[chunk]);
  }
  std::cout << "{\"type\":\"result\",\"translations\":[";
  for (size_t i = 0; i < translations.size(); ++i) { if (i) std::cout << ','; writeJsonString(translations[i]); }
  std::cout << "]}\n" << std::flush;
  return {};
}
}

int main(int argc, char** argv) {
  _setmode(_fileno(stdin), _O_BINARY);
  _setmode(_fileno(stdout), _O_BINARY);
  try {
    if (argc != 3) throw std::runtime_error("Uso: jontranslate.exe <diretório-do-modelo> <sentencepiece.bpe.model>");
    std::string line;
    if (!std::getline(std::cin, line) || line.size() > 32 * 1024 * 1024) throw std::runtime_error("Solicitação JSON ausente ou grande demais.");
    const auto request = readRequest(line);
    translate(argv[1], argv[2], request);
    return 0;
  } catch (const std::exception& error) {
    std::cerr << "jontranslate: " << error.what() << '\n';
    return 1;
  }
}
