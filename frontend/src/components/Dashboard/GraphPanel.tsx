import { Map, Loader2, BookOpen } from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { CoursesService, ProgressService } from "../../client"
import { useEffect, useState } from "react"
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Position,
  Handle,
  type Node,
  type Edge,
  type ReactFlowInstance
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"

import * as dagreLib from "dagre"
const dagre = dagreLib.graphlib ? dagreLib : (dagreLib as any).default || dagreLib;

const CustomCourseNode = ({ data }: { data: any }) => {
  const isHighlighted = data.highlighted;
  const status = data.status || 'locked';

  let borderClass = "";
  let iconClass = "";
  let textClass = "";

  if (isHighlighted) {
    borderClass = "border-yellow-400 shadow-yellow-400/40 ring-2 ring-yellow-400/50 scale-105 z-50 bg-card";
    iconClass = "bg-yellow-400/20 text-yellow-500";
    textClass = "text-yellow-500";
  } else if (status === 'completed') {
    borderClass = "border-green-500/60 shadow-green-500/20 shadow-lg bg-card hover:bg-card/80";
    iconClass = "bg-green-500/20 text-green-500";
    textClass = "text-green-500";
  } else if (status === 'eligible') {
    borderClass = "border-yellow-500/60 shadow-yellow-500/20 shadow-lg bg-card hover:bg-card/80";
    iconClass = "bg-yellow-500/20 text-yellow-500";
    textClass = "text-yellow-500";
  } else {
    borderClass = "border-muted-foreground/20 bg-muted/30 hover:bg-muted/50 opacity-70";
    iconClass = "bg-muted text-muted-foreground";
    textClass = "text-muted-foreground";
  }

  return (
    <div className={`group relative flex flex-col justify-center px-4 py-3 rounded-xl transition-all duration-300 w-[220px] min-h-[90px] ${borderClass}`}>
      <div className={`absolute inset-0 rounded-xl bg-gradient-to-br from-primary/5 to-transparent transition-opacity duration-300 pointer-events-none ${isHighlighted ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
      <Handle type="target" position={Position.Top} className="w-3 h-3 !bg-primary border-2 !border-background shadow-sm" />
      <div className="flex items-center gap-2 mb-2">
        <div className={`flex items-center justify-center w-6 h-6 rounded-md ${iconClass}`}>
          <BookOpen className="w-3.5 h-3.5" />
        </div>
        <div className={`font-bold text-sm tracking-wide ${textClass}`}>{data.id}</div>
      </div>
      <div className="text-sm font-medium line-clamp-2 leading-snug text-card-foreground">
        {data.label}
      </div>
      <Handle type="source" position={Position.Bottom} className="w-3 h-3 !bg-primary border-2 !border-background shadow-sm" />
    </div>
  )
}

const nodeTypes = { customCourse: CustomCourseNode }

const getLayoutedElements = (nodes: any[], edges: any[], direction = 'TB') => {
  if (!nodes || nodes.length === 0) return { nodes: [], edges: [] };
  try {
    const dagreGraph = new dagre.graphlib.Graph()
    dagreGraph.setDefaultEdgeLabel(() => ({}))
    
    dagreGraph.setGraph({ rankdir: direction, ranksep: 120, nodesep: 60 })
    
    nodes.forEach((node) => {
      dagreGraph.setNode(node.id, { width: 220, height: 90 })
    })
    
    edges.forEach((edge) => {
      dagreGraph.setEdge(edge.source, edge.target)
    })
    
    dagre.layout(dagreGraph)
    
    const newNodes = nodes.map((node) => {
      const nodeWithPosition = dagreGraph.node(node.id)
      if (!nodeWithPosition) return node;
      return {
        ...node,
        targetPosition: Position.Top,
        sourcePosition: Position.Bottom,
        position: {
          x: nodeWithPosition.x - 220 / 2,
          y: nodeWithPosition.y - 90 / 2,
        },
      }
    })
    
    return { nodes: newNodes, edges }
  } catch (err) {
    console.error("Dagre Layout Error:", err);
    return { nodes, edges };
  }
}

interface GraphPanelProps {
  latestMessage?: string;
  onNodeClick?: (courseId: string, courseName: string) => void;
}

export function GraphPanel({ latestMessage, onNodeClick }: GraphPanelProps) {
  const { data: roadmapData, isLoading, isError } = useQuery({
    queryKey: ["roadmap"],
    queryFn: () => CoursesService.getRoadmap(),
  })

  const { data: progressData } = useQuery({
    queryKey: ["progress"],
    queryFn: () => ProgressService.readProgress({ skip: 0, limit: 1000 }),
  })

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null)
  const [highlightedIds, setHighlightedIds] = useState<string[]>([])

  // Layout initialization & Status Calculation
  useEffect(() => {
    if (roadmapData?.nodes && roadmapData?.edges) {
      if (roadmapData.nodes.length === 0) return;

      const completedCourseIds = new Set(
        (progressData?.data || [])
          .filter(p => p.status === 'completed')
          .map(p => p.course_id)
      );

      // Determine eligible courses
      const getStatus = (courseId: string) => {
        if (completedCourseIds.has(courseId)) return 'completed';
        
        // Find all prerequisites for this course.
        // In the graph, edge goes from prerequisite (source) -> advanced course (target).
        // So for a given courseId, its prerequisites are the sources of edges where target === courseId.
        const prerequisites = roadmapData.edges
          .filter(e => e.target === courseId && e.type === "HAS_PREREQUISITE")
          .map(e => e.source);
          
        if (prerequisites.length === 0) return 'eligible';
        
        const allPreReqsCompleted = prerequisites.every(reqId => completedCourseIds.has(reqId));
        return allPreReqsCompleted ? 'eligible' : 'locked';
      };
      
      const initialNodes = roadmapData.nodes.map((n) => ({
        id: n.id,
        type: 'customCourse',
        data: { 
          label: n.name, 
          id: n.id, 
          highlighted: false,
          status: getStatus(n.id)
        },
        position: { x: 0, y: 0 },
      }))
      
      const initialEdges = roadmapData.edges.map((e) => {
        // Find source status
        const sourceStatus = getStatus(e.source);
        const targetStatus = getStatus(e.target);
        const isActive = sourceStatus === 'completed' || sourceStatus === 'eligible' || targetStatus === 'completed';
        const color = isActive ? (e.type === "HAS_COREQUISITE" ? '#f59e0b' : '#3b82f6') : '#94a3b8';
        
        return {
          id: `${e.source}-${e.target}-${e.type}`,
          source: e.source,
          target: e.target,
          type: "smoothstep",
          animated: e.type === "HAS_PREREQUISITE" && isActive,
          style: { stroke: color, strokeWidth: isActive ? 2 : 1, strokeDasharray: e.type === "HAS_COREQUISITE" ? '5,5' : 'none' },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: color,
          },
        };
      })

      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
        initialNodes,
        initialEdges
      )
      
      setNodes(layoutedNodes)
      setEdges(layoutedEdges)
    }
  }, [roadmapData, progressData])

  // Scan latest message for course IDs
  useEffect(() => {
    if (!latestMessage || !roadmapData?.nodes) return;
    const newHighlighted = roadmapData.nodes
      .filter(n => latestMessage.includes(n.id))
      .map(n => n.id);
      
    if (JSON.stringify(newHighlighted) !== JSON.stringify(highlightedIds)) {
      setHighlightedIds(newHighlighted);
    }
  }, [latestMessage, roadmapData]);

  // Apply highlights and zoom
  useEffect(() => {
    setNodes(nds => nds.map(n => ({
       ...n,
       data: { ...n.data, highlighted: highlightedIds.includes(n.id) }
    })));
    
    if (highlightedIds.length > 0 && rfInstance) {
       rfInstance.fitView({ 
         nodes: highlightedIds.map(id => ({ id })), 
         duration: 800, 
         padding: 0.5, 
         maxZoom: 1.2 
       });
    }
  }, [highlightedIds, rfInstance]);

  return (
    <div className="flex-1 w-full h-full rounded-xl overflow-hidden relative border border-border bg-card/30 shadow-inner">
      {isLoading ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 z-10">
          <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
          <span className="font-medium text-lg">Đang tải dữ liệu...</span>
        </div>
      ) : isError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 z-10 text-destructive">
          <p className="text-lg font-medium">Đã có lỗi xảy ra khi tải dữ liệu lộ trình.</p>
        </div>
      ) : (!roadmapData || roadmapData.nodes.length === 0) ? (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10 text-muted-foreground flex-col">
            <Map className="w-20 h-20 mb-6 opacity-20" />
            <p className="text-xl font-medium text-foreground">Chưa có dữ liệu lộ trình từ Graph Database</p>
            <p className="text-base opacity-70 mt-2">Vui lòng thêm dữ liệu khóa học vào Neo4j để tự động vẽ biểu đồ.</p>
        </div>
      ) : nodes.length === 0 ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 z-10">
          <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
          <span className="font-medium text-lg">Đang tính toán sơ đồ...</span>
        </div>
      ) : (
        <div className="w-full h-full min-h-[500px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            onInit={setRfInstance}
            onNodeClick={(_, node) => {
              if (onNodeClick) {
                onNodeClick(node.id, node.data.label as string);
              }
            }}
            fitView
            attributionPosition="bottom-right"
            className="bg-dot-pattern"
            style={{ width: '100%', height: '100%' }}
            minZoom={0.05}
          >
            <MiniMap 
              className="rounded-lg shadow-xl overflow-hidden border border-border !bg-card"
              maskColor="hsl(var(--background) / 0.7)"
              nodeColor="hsl(var(--primary) / 0.5)"
            />
            <Controls className="flex flex-col gap-2 p-1 rounded-xl bg-card border border-border shadow-lg [&>button]:!border-b-border [&>button]:!bg-transparent [&>button]:hover:!bg-primary/10 [&>button]:!text-foreground [&>button]:rounded-md transition-colors" />
            <Background gap={32} size={1.5} color="hsl(var(--primary) / 0.15)" />
          </ReactFlow>
        </div>
      )}
    </div>
  )
}
