"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Badge, Button, Container, Group, NumberInput, Select, Stack, Table, TextInput, Title } from "@mantine/core";

export default function Page() {
  const [data, setData] = useState<{ agents: any[]; requests: any[] }>({ agents: [], requests: [] });
  const [msg, setMsg] = useState("");
  const [pFilter, setPFilter] = useState<string | null>("all");
  const [aFilter, setAFilter] = useState<string | null>("all");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<string | null>("2");
  const [skill, setSkill] = useState<string | null>("api");
  const [effort, setEffort] = useState<number | string>(1);

  const load = async () => {
    const res = await fetch("/api/queue", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  };

  useEffect(() => { void load(); }, []);

  const runAssign = async () => {
    const res = await fetch("/api/assign", { method: "POST" });
    const json = await res.json();
    if (!res.ok) return setMsg(json.error || "Assign failed");
    setData({ agents: json.agents, requests: json.requests });
    setMsg(`Assigned ${json.assignedCount}. Unassigned: ${json.unassignedIds.join(", ") || "none"}`);
  };

  const addRequest = async (e: FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, priority: Number(priority), skill, effortPoints: Number(effort) }),
    });
    const json = await res.json();
    if (!res.ok) return setMsg(json.error || "Invalid input");
    setTitle("");
    setMsg(`Added ${json.request.id}`);
    await load();
  };

  const rows = data.requests.filter((r) =>
    (pFilter === "all" || String(r.priority) === pFilter) &&
    (aFilter === "all" || (aFilter === "assigned" ? r.assignedAgentId : !r.assignedAgentId))
  );

  return (
    <Container size="md" py="md">
      <Stack>
        <Group justify="space-between">
          <Title order={2}>Ops Queue</Title>
          <Button onClick={runAssign}>Run assignment</Button>
        </Group>
        {msg && <Alert>{msg}</Alert>}
        <Group>{data.agents.map((a) => <Badge key={a.id} variant="light">{a.id} {a.name}: {a.remainingCapacity}/{a.capacityPoints} pts ({a.skills.join(",")})</Badge>)}</Group>
        <form onSubmit={addRequest}>
          <Group align="end">
            <TextInput label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <Select label="Priority" value={priority} onChange={setPriority} data={["1", "2", "3"]} w={90} />
            <Select label="Skill" value={skill} onChange={setSkill} data={["api", "ui", "data", "security"]} w={110} />
            <NumberInput label="Effort" value={effort} onChange={setEffort} min={1} max={5} w={80} />
            <Button type="submit">Add</Button>
          </Group>
        </form>
        <Group>
          <Select value={pFilter} onChange={setPFilter} data={[{ value: "all", label: "All priorities" }, { value: "1", label: "P1" }, { value: "2", label: "P2" }, { value: "3", label: "P3" }]} />
          <Select value={aFilter} onChange={setAFilter} data={[{ value: "all", label: "All" }, { value: "assigned", label: "Assigned" }, { value: "unassigned", label: "Unassigned" }]} />
        </Group>
        <Table.ScrollContainer minWidth={550}>
          <Table striped highlightOnHover>
            <Table.Thead><Table.Tr><Table.Th>Request</Table.Th><Table.Th>Priority</Table.Th><Table.Th>Skill</Table.Th><Table.Th>Effort</Table.Th><Table.Th>Status</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td>{r.id} · {r.title}</Table.Td>
                  <Table.Td>P{r.priority}</Table.Td>
                  <Table.Td>{r.skill}</Table.Td>
                  <Table.Td>{r.effortPoints}</Table.Td>
                  <Table.Td><Badge color={r.assignedAgentId ? "green" : "orange"}>{r.assignedAgentId ?? r.unassignedReason ?? "unassigned"}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Stack>
    </Container>
  );
}