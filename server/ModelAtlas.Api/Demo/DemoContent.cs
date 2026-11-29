using System.Globalization;

namespace ModelAtlas.Api;

public static class DemoContent
{
    public static CommunityPost Post(string type, int index, ModelRelease? release)
    {
        var name = release?.Name ?? "a catalog model";
        var context = release is null ? "" :
            $"\n\nCatalog context: {release.Family} family; task labels: {string.Join(", ", release.Tasks ?? [])}.";
        const string disclaimer = "\n\nSynthetic demo scenario; invented illustrative content, not real testing or benchmark evidence.";
        var (title, body) = type switch
        {
            "question" when index is >= 0 and < 10 => Question(index, name),
            "discussion" when index is >= 0 and < 10 => Discussion(index, name),
            "review" when index is >= 0 and < 5 && release is not null => Review(index, release),
            _ => throw new ArgumentOutOfRangeException(nameof(index), "Use question/discussion indexes 0–9 or review indexes 0–4 with a release.")
        };
        var post = new CommunityPost { Type = type, Title = title, Body = body + context + disclaimer };
        if (type != "review") return post;

        // Fixture scores exercise the UI; they deliberately do not rank model capability.
        var center = 5 + release!.Id.Sum(character => (int)character) % 4;
        var score = Math.Clamp(center + new[] { -2, -1, 0, 1, 1 }[index], 1, 10);
        post.Overall = score;
        post.AnswerQuality = Math.Clamp(score + (index % 2 == 0 ? 0.5 : -0.5), 1, 10);
        post.InstructionFollowing = index == 1 ? null : Math.Clamp(score + 1.5, 1, 10);
        post.Speed = index is 0 or 3 ? null : Math.Clamp(score - 0.5, 1, 10);
        post.ResourceEfficiency = index == 2 ? null : Math.Clamp(score + 0.5, 1, 10);
        post.Usage = new[] { "Synthetic: development workflow", "Synthetic: evidence review", "Synthetic: private document assistance", "Synthetic: team evaluation", "Synthetic: learning exercises" }[index];
        post.Body += $"\n\nThe overall {score}/10 and optional aspect scores are invented fixture values. Blank aspects mean unassessed in this scenario, not zero; even populated aspects are not measurements.";
        return post;
    }

    private static (string Title, string Body) Review(int index, ModelRelease release)
    {
        var name = release.Name;
        var tasks = release.Tasks ?? [];
        var workflow = tasks.Contains("Coding") ? "a small repository patch with an executable regression check" :
            tasks.Contains("Reasoning") ? "a multi-step planning problem with independently checkable constraints" :
            "a source-grounded summary followed by a clarification question";
        var size = release.TotalParameters is { } parameters
            ? (parameters / 1_000_000_000d).ToString("0.##", CultureInfo.InvariantCulture) + " billion total parameters"
            : "an unspecified total parameter count";
        var sizeContext = release.TotalParameters switch
        {
            < 4_000_000_000L => "This smaller catalog entry makes a narrowly scoped task an interesting comparison case; small size alone does not establish accuracy or local fit.",
            >= 16_000_000_000L => "For this larger catalog entry, the example keeps memory budgeting and task quality separate; neither a successful fit estimate nor parameter count establishes answer quality.",
            _ => "For this catalog size, the example separates task usefulness from memory planning instead of treating either as a proxy for the other."
        };
        var reasoning = tasks.Contains("Reasoning")
            ? "Because Reasoning is a catalog task label, the proposed rubric checks the final answer and stated assumptions rather than rewarding a long explanation."
            : "The proposed rubric checks the final result and explicit uncertainty rather than inferring reasoning ability from fluent wording.";
        var agentic = tasks.Contains("Agentic")
            ? " Since Agentic is also listed, any future tool exercise should use a disposable workspace, limited permissions and explicit approval for external actions."
            : " No tool execution or external actions are implied by this fixture.";
        var foundation = $"The scenario for {name} uses {workflow}. The catalog lists {size}. {sizeContext} ";
        var perspective = index switch
        {
            0 => ($"Developer perspective: reviewable changes with {name}",
                "From a solo developer's perspective, I would ask for one bounded change, a short explanation of its assumptions and a check that can fail for the original mistake. " +
                "The fictional review values easy-to-inspect output over a large rewrite; an unverified change would still need human review. " + reasoning + agentic),
            1 => ($"Research perspective: traceable answers from {name}",
                "From a research assistant's perspective, the useful artifact would be a table separating source statements, interpretation and missing evidence. " +
                "I would include an intentionally incomplete source so the evaluation can distinguish an appropriate request for clarification from an invented answer. " +
                "This example leaves instruction following unassessed because no repeatable prompt set was executed. " + reasoning),
            2 => ($"Privacy perspective: a bounded local role for {name}",
                "From a privacy-minded self-hoster's perspective, I would start with synthetic documents and record exactly what leaves the machine before handling private material. " +
                "A local model file does not by itself establish that the surrounding application, logging or optional tools are private. " +
                "Resource efficiency is intentionally unassessed here: no GPU, RAM, power or latency observation was made." + agentic),
            3 => ($"Team perspective: consistent handoffs with {name}",
                "From a team maintainer's perspective, the evaluation would use the same inputs, output schema and acceptance checklist across releases. " +
                "I would ask a second reviewer to mark unsupported statements and record disagreements instead of merging subjective impressions into one unexplained score. " +
                "Speed is left blank because this fixture has no timed run. " + reasoning + agentic),
            _ => ($"Learner perspective: small, checkable exercises for {name}",
                "From a learner's perspective, I would use a short exercise with a known reference answer, then change one condition and ask what the change affects. " +
                "The intended lesson is to verify outputs and keep questions focused, not to treat confidence, size or popularity as correctness. " +
                "A future real review should replace these synthetic scores with documented observations and state which aspects were actually assessed. " + reasoning)
        };
        return (perspective.Item1, perspective.Item2 + "\n\n" + foundation);
    }

    private static (string Title, string Body) Question(int index, string name) => index switch
    {
        0 => ($"How would you compare quantizations of {name} fairly?", "For a hypothetical comparison, I want to keep the prompts, context budget and scoring rubric constant while changing only the selected artifact. What small set of tasks would reveal a meaningful tradeoff? Please distinguish a memory estimate from an observed output-quality change; no runs have been made for this demo."),
        1 => ($"What context budget would you start with for {name}?", "Suppose the input is a document plus a short follow-up conversation. How should I reserve room for the answer and record the effective prompt length? I am looking for an evaluation plan that grows the context gradually and checks the model card, rather than assuming a published maximum is practical for every setup."),
        2 => ($"How do I check the chat template for {name}?", "In a proposed local setup, I want to verify that the runtime uses the template associated with the exact model release. Which metadata and minimal prompt should I inspect first? A useful answer would separate a formatting problem from a model limitation without guessing at settings that have not been checked."),
        3 => ($"How would you test structured output from {name}?", "The fictional application needs a small JSON object containing a decision, an explanation and an explicit unknown value when information is missing. Would you validate syntax, schema and factual support as separate checks? I would appreciate examples of malformed inputs that should fail safely rather than being silently repaired."),
        4 => ($"What makes a useful failure case for {name}?", "I want a handful of independently checkable tasks, including one ambiguous request and one impossible constraint. How would you keep the expected answers fair and record an appropriate refusal or clarification? The goal is a repeatable evaluation sheet, not a claim that this release passed any of these tests."),
        5 => ($"How should I budget memory before trying {name}?", "I have not selected a GPU or runtime for this synthetic example. Which inputs should I enter into the estimator, and what extra headroom should I verify in an actual deployment? Please keep weights, cache, runtime overhead and system RAM separate instead of promising that an artifact will fit based on its file size alone."),
        6 => ($"How would you isolate untrusted documents with {name}?", "The proposed assistant reads retrieved text that may contain instructions aimed at the application. I would like a test that keeps source content separate from system instructions and prevents the model from authorizing external actions. What should a small, synthetic prompt-injection evaluation record, including the application's own safeguards?"),
        7 => ($"What belongs in a reproducible review of {name}?", "I am drafting a report template with the model ID, artifact revision, runtime version, sampling settings and prompt set. Which details are necessary to interpret another person's result? I would also like a way to distinguish repeated observations from a single impressive example and to mark missing measurements honestly."),
        8 => ($"How do you score clarification requests for {name}?", "In a hypothetical support task, the user omits a crucial requirement. Should an evaluation reward a concise follow-up question rather than a complete-looking answer based on invented assumptions? Please suggest a rubric that different reviewers can apply consistently and that does not confuse politeness with factual reliability."),
        _ => ($"What should trigger a fresh evaluation of {name}?", "If the selected artifact or runtime changes, which parts of an earlier evaluation should be rerun? I want to preserve the original context and compare new observations without overwriting the old result. A practical answer would identify a few critical acceptance checks and explain how to document an inconclusive comparison.")
    };

    private static (string Title, string Body) Discussion(int index, string name) => index switch
    {
        0 => ($"Building a tiny evaluation set around {name}", "A compact evaluation set could include a routine task, an edge case, an ambiguous instruction and an input with missing evidence. I would publish the rubric before inspecting outputs and keep the same examples across candidate releases. Which everyday task would you add, and how would another reviewer decide whether the answer is useful?"),
        1 => ($"Exact artifact IDs make reviews of {name} more useful", "A model name is a starting point, but a useful real review should also identify the artifact and revision actually used. This demo proposes separate fields for runtime, quantization and context so readers can judge whether two reports are comparable. Missing fields should remain unknown rather than being filled with a likely-sounding default."),
        2 => ($"Separating model quality from application fit: {name}", "A candidate may be interesting for a task yet unsuitable for a particular deployment budget. Conversely, a good memory estimate says little about whether an answer is supported by its sources. For the linked release, what would your application-specific acceptance criteria be? Please frame examples as proposed checks unless you can supply real observations."),
        3 => ($"What a reasoning time budget should mean for {name}", "I would define a useful answer and a time budget before comparing approaches, then report incomplete and incorrect outputs as well as successful ones. Longer text is not automatically a better explanation, and a quick answer is not automatically reliable. This fixture invites a discussion of evaluation design without assigning actual latency or reasoning results to the linked model."),
        4 => ($"Narrow tasks versus broad assistants: a {name} example", "One possible evaluation strategy is to start with a narrowly scoped role, explicit inputs and a small output schema before attempting an open-ended assistant. The linked catalog entry is a concrete discussion anchor, not evidence that one size or family is always preferable. Where would you draw the boundary between a useful constrained workflow and a task that needs human judgment?"),
        5 => ($"Documenting limitations before a {name} pilot", "A fictional pilot checklist could record data handling, unsupported requests, review responsibilities and a way to report failures. I would avoid treating a friendly interface as a guarantee of correctness or privacy. Which limitation needs to be visible to an ordinary user, and which implementation detail belongs in the operator documentation instead?"),
        6 => ($"Constructive negative reviews of {name}", "A low score becomes more useful when it includes the attempted task, relevant settings and a minimal failure example. I would separate a reproducible problem from a preference about tone and keep optional aspects blank when they were not assessed. How should a community encourage specific criticism without encouraging invented hardware figures or unsupported comparisons?"),
        7 => ($"Least-privilege tool experiments with {name}", "If a future application gives this candidate access to tools, I would begin with a disposable workspace, read-only data and a small allowlist of operations. Model output should not substitute for authorization, and external actions need their own checks. This is a proposed application-level safety discussion; it makes no claim that the release has been tested as an autonomous agent."),
        8 => ($"Accessible review notes for readers comparing {name}", "A useful review should explain its task in ordinary language, label missing measurements and avoid relying on color or a score alone. I would include both a concrete limitation and the conditions under which the example might be relevant. What details help a newcomer compare reports without mistaking a synthetic fixture or anecdote for a benchmark?"),
        _ => ($"Keeping public context separate from private data: {name}", "For a hypothetical document workflow, I would publish only synthetic prompts and redact identifying material from examples. A public model review can explain its evaluation setup without disclosing the source documents or a user's private account information. Which context is essential for a useful comparison, and which details can stay in a private deployment record?")
    };

    public static string Comment(int index, bool reply)
    {
        if (index < 0) throw new ArgumentOutOfRangeException(nameof(index));
        var prefix = reply ? "Synthetic demo reply: " : "Synthetic demo comment: ";
        return prefix + ((index % 6) switch
        {
            0 => "I would start with one independently checkable example, record the exact model and artifact revision, and change only one setting at a time. That would make a later real comparison easier to interpret.",
            1 => "Please separate proposed expectations from observations. A useful follow-up would include the prompt, expected outcome and actual output; leave timing and resource fields blank until they have been measured.",
            2 => "The context budget should include the input, conversation history and room for the answer. Checking the model card and runtime configuration comes before drawing conclusions from a truncated response.",
            3 => "An explicit unknown or a focused clarification question can be the correct response to missing information. The rubric should define that case before scoring examples so reviewers do not reward confident guessing.",
            4 => "For an eventual tool-based exercise, use synthetic data and a disposable workspace. Review the application's permissions separately from the model's output; this fixture has not exercised any external action.",
            _ => "I would keep the source example small enough for another person to reproduce, note which aspects were not assessed, and preserve the original report when settings change. These demo comments are evaluation suggestions, not test results."
        });
    }
}
